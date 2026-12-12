import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { MeshoptDecoder as createThreeMeshoptDecoder } from 'three-stdlib';

const EXTENSION = 'EXT_meshopt_compression';
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const MIN_VIEW_BYTES = 512;
const MIN_SAVINGS_BYTES = 128;
const COMPONENT_BYTES = new Map([
    [5120, 1],
    [5121, 1],
    [5122, 2],
    [5123, 2],
    [5125, 4],
    [5126, 4],
]);
const TYPE_COMPONENTS = new Map([
    ['SCALAR', 1],
    ['VEC2', 2],
    ['VEC3', 3],
    ['VEC4', 4],
    ['MAT2', 4],
    ['MAT3', 9],
    ['MAT4', 16],
]);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const jobs = [
    {
        input: path.join(root, '.tmp/secrets-models/hooded-robot-refined.uncompressed.glb'),
        output: path.join(root, 'public/secrets/models/hooded-robot-refined.glb'),
    },
    {
        input: path.join(root, 'assets/secrets/robot-dog.glb'),
        output: path.join(root, 'public/secrets/models/robot-dog.glb'),
    },
];

const align4 = value => (value + 3) & ~3;

const parseGlb = data => {
    if (data.readUInt32LE(0) !== 0x46546c67 || data.readUInt32LE(4) !== 2) {
        throw new Error('Expected a glTF 2.0 binary file');
    }
    if (data.readUInt32LE(8) !== data.length) {
        throw new Error('GLB header length does not match the file length');
    }

    let json;
    let binary;
    for (let offset = 12; offset < data.length;) {
        const length = data.readUInt32LE(offset);
        const type = data.readUInt32LE(offset + 4);
        const payload = data.subarray(offset + 8, offset + 8 + length);
        if (type === JSON_CHUNK) json = JSON.parse(payload.toString('utf8').trimEnd());
        if (type === BIN_CHUNK) binary = payload;
        offset += 8 + length;
    }
    if (!json || !binary || json.buffers?.length !== 1 || json.buffers[0].uri) {
        throw new Error('Expected one embedded GLB buffer');
    }
    if (json.extensionsUsed?.includes(EXTENSION)) {
        throw new Error('Input is already meshopt-compressed');
    }
    return { binary, json };
};

const buildGlb = (json, binary) => {
    const jsonSource = Buffer.from(JSON.stringify(json));
    const jsonLength = align4(jsonSource.length);
    const binaryLength = align4(binary.length);
    const output = Buffer.alloc(12 + 8 + jsonLength + 8 + binaryLength);
    output.writeUInt32LE(0x46546c67, 0);
    output.writeUInt32LE(2, 4);
    output.writeUInt32LE(output.length, 8);
    output.writeUInt32LE(jsonLength, 12);
    output.writeUInt32LE(JSON_CHUNK, 16);
    jsonSource.copy(output, 20);
    output.fill(0x20, 20 + jsonSource.length, 20 + jsonLength);
    output.writeUInt32LE(binaryLength, 20 + jsonLength);
    output.writeUInt32LE(BIN_CHUNK, 24 + jsonLength);
    binary.copy(output, 28 + jsonLength);
    return output;
};

const hashBytes = bytes => createHash('sha256').update(bytes).digest('hex');

const remapBufferViewReferences = (json, remap) => {
    for (const accessor of json.accessors || []) {
        if (accessor.bufferView !== undefined) accessor.bufferView = remap[accessor.bufferView];
        if (accessor.sparse?.indices) accessor.sparse.indices.bufferView = remap[accessor.sparse.indices.bufferView];
        if (accessor.sparse?.values) accessor.sparse.values.bufferView = remap[accessor.sparse.values.bufferView];
    }
    for (const image of json.images || []) {
        if (image.bufferView !== undefined) image.bufferView = remap[image.bufferView];
    }
    for (const shader of json.shaders || []) {
        if (shader.bufferView !== undefined) shader.bufferView = remap[shader.bufferView];
    }
};

const deduplicateBufferViews = (json, binary) => {
    const unique = [];
    const expected = [];
    const remap = [];
    const keys = new Map();

    json.bufferViews.forEach((view, index) => {
        const bytes = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
        const metadata = { ...view };
        delete metadata.buffer;
        delete metadata.byteLength;
        delete metadata.byteOffset;
        const key = `${JSON.stringify(metadata)}:${view.byteLength}:${hashBytes(bytes)}`;
        const candidate = keys.get(key);
        if (candidate !== undefined && Buffer.compare(expected[candidate], bytes) === 0) {
            remap[index] = candidate;
            return;
        }
        remap[index] = unique.length;
        keys.set(key, unique.length);
        unique.push({ ...view });
        expected.push(Buffer.from(bytes));
    });

    json.bufferViews = unique;
    remapBufferViewReferences(json, remap);
    return { expected, removed: remap.length - unique.length };
};

const remapAccessorReferences = (json, remap) => {
    for (const mesh of json.meshes || []) {
        for (const primitive of mesh.primitives || []) {
            if (primitive.indices !== undefined) primitive.indices = remap[primitive.indices];
            for (const name of Object.keys(primitive.attributes || {})) {
                primitive.attributes[name] = remap[primitive.attributes[name]];
            }
            for (const target of primitive.targets || []) {
                for (const name of Object.keys(target)) target[name] = remap[target[name]];
            }
        }
    }
    for (const animation of json.animations || []) {
        for (const sampler of animation.samplers || []) {
            sampler.input = remap[sampler.input];
            sampler.output = remap[sampler.output];
        }
    }
    for (const skin of json.skins || []) {
        if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = remap[skin.inverseBindMatrices];
    }
    for (const node of json.nodes || []) {
        const attributes = node.extensions?.EXT_mesh_gpu_instancing?.attributes;
        for (const name of Object.keys(attributes || {})) attributes[name] = remap[attributes[name]];
    }
};

const deduplicateAccessors = json => {
    const unique = [];
    const remap = [];
    const keys = new Map();
    for (const accessor of json.accessors || []) {
        const key = JSON.stringify(accessor);
        if (keys.has(key)) {
            remap.push(keys.get(key));
        } else {
            remap.push(unique.length);
            keys.set(key, unique.length);
            unique.push(accessor);
        }
    }
    const removed = remap.length - unique.length;
    json.accessors = unique;
    remapAccessorReferences(json, remap);
    return removed;
};

const getIndexAccessors = json => {
    const indices = new Set();
    for (const mesh of json.meshes || []) {
        for (const primitive of mesh.primitives || []) {
            if (primitive.indices !== undefined) indices.add(primitive.indices);
        }
    }
    return indices;
};

const getCompressionLayout = (json, viewIndex, sourceLength, indexAccessors) => {
    const references = [];
    json.accessors.forEach((accessor, index) => {
        if (accessor.bufferView === viewIndex) references.push({ accessor, index });
    });
    if (!references.length || references.some(({ accessor }) => accessor.sparse || (accessor.byteOffset || 0) !== 0)) return null;

    const layouts = references.map(({ accessor, index }) => {
        const componentBytes = COMPONENT_BYTES.get(accessor.componentType);
        const components = TYPE_COMPONENTS.get(accessor.type);
        if (!componentBytes || !components) return null;
        const stride = json.bufferViews[viewIndex].byteStride || componentBytes * components;
        return { count: accessor.count, index: indexAccessors.has(index), stride };
    });
    if (layouts.includes(null)) return null;
    const first = layouts[0];
    if (layouts.some(layout => layout.count !== first.count || layout.stride !== first.stride || layout.index !== first.index)) return null;
    if (first.count * first.stride !== sourceLength) return null;
    if (first.index) {
        if (![2, 4].includes(first.stride)) return null;
        return { count: first.count, mode: 'INDICES', stride: first.stride };
    }
    if (first.stride > 256 || first.stride % 4 !== 0) return null;
    return { count: first.count, mode: 'ATTRIBUTES', stride: first.stride };
};

const appendAligned = (chunks, bytes, currentLength) => {
    const offset = align4(currentLength);
    if (offset > currentLength) chunks.push(Buffer.alloc(offset - currentLength));
    chunks.push(Buffer.from(bytes));
    return { nextLength: offset + bytes.length, offset };
};

const verifyPackedViews = async (json, binary, expected) => {
    const decoder = typeof createThreeMeshoptDecoder === 'function'
        ? createThreeMeshoptDecoder()
        : createThreeMeshoptDecoder;
    await decoder.ready;

    for (let index = 0; index < json.bufferViews.length; index += 1) {
        const view = json.bufferViews[index];
        const extension = view.extensions?.[EXTENSION];
        let actual;
        if (extension) {
            const source = binary.subarray(extension.byteOffset || 0, (extension.byteOffset || 0) + extension.byteLength);
            actual = Buffer.alloc(extension.count * extension.byteStride);
            decoder.decodeGltfBuffer(actual, extension.count, extension.byteStride, source, extension.mode, extension.filter || 'NONE');
        } else {
            actual = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
        }
        if (Buffer.compare(actual, expected[index]) !== 0) {
            throw new Error(`Decoded bufferView ${index} differs from its source bytes`);
        }
    }
};

const packModel = async ({ input, output }) => {
    const source = await readFile(input);
    const { binary: sourceBinary, json } = parseGlb(source);
    const { expected, removed: removedViews } = deduplicateBufferViews(json, sourceBinary);
    const removedAccessors = deduplicateAccessors(json);
    const indexAccessors = getIndexAccessors(json);
    const chunks = [];
    let binaryLength = 0;
    let fallbackLength = 0;
    let compressedViews = 0;

    await MeshoptEncoder.ready;
    for (let index = 0; index < json.bufferViews.length; index += 1) {
        const view = json.bufferViews[index];
        const sourceBytes = expected[index];
        const layout = getCompressionLayout(json, index, sourceBytes.length, indexAccessors);
        const encoded = layout && sourceBytes.length >= MIN_VIEW_BYTES
            ? MeshoptEncoder.encodeGltfBuffer(sourceBytes, layout.count, layout.stride, layout.mode, 0)
            : null;

        if (encoded && encoded.length + MIN_SAVINGS_BYTES <= sourceBytes.length) {
            const appended = appendAligned(chunks, encoded, binaryLength);
            binaryLength = appended.nextLength;
            const fallbackOffset = align4(fallbackLength);
            fallbackLength = fallbackOffset + sourceBytes.length;
            view.buffer = 1;
            view.byteOffset = fallbackOffset;
            view.extensions = {
                ...(view.extensions || {}),
                [EXTENSION]: {
                    buffer: 0,
                    byteLength: encoded.length,
                    byteOffset: appended.offset,
                    byteStride: layout.stride,
                    count: layout.count,
                    mode: layout.mode,
                },
            };
            compressedViews += 1;
        } else {
            const appended = appendAligned(chunks, sourceBytes, binaryLength);
            binaryLength = appended.nextLength;
            view.buffer = 0;
            view.byteOffset = appended.offset;
        }
    }

    if (!compressedViews) throw new Error(`No worthwhile views found in ${input}`);
    const binary = Buffer.concat(chunks, binaryLength);
    json.buffers = [
        { byteLength: binary.length },
        {
            byteLength: fallbackLength,
            extensions: { [EXTENSION]: { fallback: true } },
        },
    ];
    json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), EXTENSION])];
    json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), EXTENSION])];

    await verifyPackedViews(json, binary, expected);
    const packed = buildGlb(json, binary);
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, packed);
    return {
        compressedViews,
        inputBytes: source.length,
        outputBytes: packed.length,
        removedAccessors,
        removedViews,
    };
};

for (const job of jobs) {
    const result = await packModel(job);
    const reduction = ((1 - result.outputBytes / result.inputBytes) * 100).toFixed(1);
    console.log(`${path.relative(root, job.output)}: ${result.inputBytes} -> ${result.outputBytes} bytes (${reduction}% smaller), ${result.compressedViews} compressed views, ${result.removedViews} duplicate views, ${result.removedAccessors} duplicate accessors; decoded bytes verified`);
}
