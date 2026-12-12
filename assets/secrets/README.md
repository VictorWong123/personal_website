# Secrets model sources

This directory contains the editable and offline source assets for the `/secrets` experience.

- `hooded-robot-refined.blend` is the editable hero source.
- `hooded-robot.glb` is the original hero input used by the Blender generator.
- `robot-dog.glb` is the uncompressed companion source.
- `terrain-projector.glb` is a preserved offline source. The current terrain and projector are procedural.

The original GLBs are kept byte-for-byte, including their embedded metadata. Only compressed runtime exports belong in `public/secrets/models`.

## Rebuild the runtime models

The Blender generator starts from `assets/secrets/hooded-robot.glb`. It overwrites `assets/secrets/hooded-robot-refined.blend` and writes the temporary uncompressed export to `.tmp/secrets-models/hooded-robot-refined.uncompressed.glb`. Run it from the repository root with Blender 4.5.17 only when intentionally rebuilding the hero from the original model.

```sh
blender --background --python tools/secrets/refine_character.py
```

To preserve custom manual changes, open the edited `.blend` file and export it directly to `.tmp/secrets-models/hooded-robot-refined.uncompressed.glb`. Do not run the generator first.

Create both runtime GLBs with the packer.

```sh
npm run models:pack
```

The packer reads `.tmp/secrets-models/hooded-robot-refined.uncompressed.glb` and `assets/secrets/robot-dog.glb`, then writes the two GLBs in `public/secrets/models`. It removes exact duplicate buffer views/accessors and applies lossless `EXT_meshopt_compression` only when a view is large enough to produce a worthwhile reduction. It does not quantize, filter, simplify, reorder triangles, resize textures, or change animation samples.

Every packed view is decoded with the same `three-stdlib` Meshopt decoder used by the site and compared byte-for-byte with its source before the output is written. The temporary uncompressed hero export stays under the ignored `.tmp` directory. The repository keeps one editable hero source and one runtime hero GLB without storing a duplicate uncompressed export.
