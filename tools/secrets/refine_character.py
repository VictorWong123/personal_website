"""Build the refined, rigged portfolio character from the original authored GLB."""

from math import cos, pi, sin
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "assets/secrets/hooded-robot.glb"
SOURCE = ROOT / "assets/secrets/hooded-robot-refined.blend"
OUTPUT = ROOT / ".tmp/secrets-models/hooded-robot-refined.uncompressed.glb"


def material(name, color, metallic=0.0, roughness=0.7):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat


def emissive_material(name, color, strength=1.0):
    mat = material(name, color, metallic=.15, roughness=.45)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = strength
    return mat


def skinned_mesh(name, vertices, faces, rig, weights, mat):
    mesh = bpy.data.meshes.new(f"{name}Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = rig
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = rig
    groups = {bone: obj.vertex_groups.new(name=bone) for bone in set(b for vw in weights for b, _ in vw)}
    for index, vertex_weights in enumerate(weights):
        for bone, weight in vertex_weights:
            if weight > 0:
                groups[bone].add([index], weight, "REPLACE")
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return obj


def inset_strip(name, points, half_width, rig, bone, mat):
    vertices, faces, weights = [], [], []
    for point in points:
        vertices.extend([
            (point[0] - half_width, point[1], point[2]),
            (point[0] + half_width, point[1], point[2]),
        ])
        weights.extend([[(bone, 1.0)], [(bone, 1.0)]])
    for index in range(len(points) - 1):
        start = index * 2
        faces.append((start, start + 2, start + 3, start + 1))
    return skinned_mesh(name, vertices, faces, rig, weights, mat)


def tube(name, start, end, radii, rig, bone, mat, segments=18, rings=7, ripple=0.025, rounded_start=False):
    start, end = Vector(start), Vector(end)
    up = (end - start).normalized()
    side = up.cross(Vector((0, 1, 0))).normalized()
    if side.length < 0.1:
        side = up.cross(Vector((1, 0, 0))).normalized()
    front = side.cross(up).normalized()
    vertices, faces, weights = [], [], []
    for row in range(rings):
        t = row / (rings - 1)
        center = start.lerp(end, t)
        start_profile = min(1, .45 + t * (rings - 1) * .38) if rounded_start else 1
        radius = (radii[0] * (1 - t) + radii[1] * t) * (1 + sin(t * pi * 5) * ripple) * start_profile
        for column in range(segments):
            angle = column / segments * pi * 2
            vertices.append(tuple(center + side * cos(angle) * radius + front * sin(angle) * radius * .84))
            weights.append([(bone, 1.0)])
    for row in range(rings - 1):
        for column in range(segments):
            nxt = (column + 1) % segments
            a = row * segments + column
            faces.append((a, row * segments + nxt, (row + 1) * segments + nxt, (row + 1) * segments + column))
    faces.append(tuple(reversed(range(segments))))
    faces.append(tuple((rings - 1) * segments + column for column in range(segments)))
    return skinned_mesh(name, vertices, faces, rig, weights, mat)


def torso(rig, cloth):
    segments, row_count = 48, 52
    profile = [(0.91, .205, .145), (1.04, .21, .15), (1.18, .225, .155), (1.34, .25, .165), (1.44, .32, .18), (1.48, .30, .175), (1.52, .24, .155), (1.54, .19, .14)]
    def radius(z, index):
        for lower, upper in zip(profile, profile[1:]):
            if lower[0] <= z <= upper[0]:
                amount = (z - lower[0]) / (upper[0] - lower[0])
                return lower[index] * (1 - amount) + upper[index] * amount
        return profile[-1][index]
    vertices, faces, weights = [], [], []
    for row in range(row_count):
        z = .91 + row / (row_count - 1) * .63
        rx, ry = radius(z, 1), radius(z, 2)
        for column in range(segments):
            angle = column / segments * 2 * pi
            front = max(0.0, -sin(angle))
            diagonal = sin(angle * 5.3 + z * 24) * .009
            crossing_fold = max(0.0, sin(angle + (z - .91) * 7.5)) ** 2 * .008 * front
            fold = diagonal + sin(angle * 9 - z * 17) * .005 + crossing_fold
            x = cos(angle) * (rx + fold)
            y = sin(angle) * (ry + fold * .55) - (.02 * sin((x / rx + 1) * pi) if sin(angle) < 0 else 0)
            vertices.append((x, y, z))
            chest = max(0.0, min(1.0, (z - 1.2) / .32))
            weights.append([("spine", 1 - chest), ("chest", chest)])
    for row in range(row_count - 1):
        for column in range(segments):
            nxt = (column + 1) % segments
            faces.append((row * segments + column, row * segments + nxt, (row + 1) * segments + nxt, (row + 1) * segments + column))
    skinned_mesh("Sculpted asymmetric tunic", vertices, faces, rig, weights, cloth)


def shoulder_joint(name, center, rig, bone, mat):
    columns, rows = 24, 12
    vertices, faces, weights = [], [], []
    for row in range(rows + 1):
        polar = row / rows * pi
        for column in range(columns):
            angle = column / columns * 2 * pi
            vertices.append((
                center[0] + sin(polar) * cos(angle) * .105,
                center[1] + sin(polar) * sin(angle) * .095,
                center[2] + cos(polar) * .095,
            ))
            weights.append([(bone, 1.0)])
    for row in range(rows):
        for column in range(columns):
            nxt = (column + 1) % columns
            faces.append((row * columns + column, (row + 1) * columns + column, (row + 1) * columns + nxt, row * columns + nxt))
    skinned_mesh(name, vertices, faces, rig, weights, mat)


def trousers_and_sash(rig, cloth):
    segments, rows = 40, 38
    for side, x in (("L", .13), ("R", -.13)):
        vertices, faces, weights = [], [], []
        for row in range(rows):
            t = row / (rows - 1)
            z = 1.00 - t * .50
            billow = sin(t * pi) ** .9
            rx, ry = .112 + billow * .043, .125 + billow * .038
            for column in range(segments):
                angle = column / segments * 2 * pi
                fold = sin(angle * 7 + t * 13) * .008 * billow
                front_lift = .022 * sin(t * pi) if sin(angle) < -.6 else 0
                vertices.append((x + cos(angle) * (rx + fold), sin(angle) * (ry + fold), z + front_lift))
                weights.append([(f"thigh.{side}", 1.0)])
        for row in range(rows - 1):
            for column in range(segments):
                nxt = (column + 1) % segments
                a = row * segments + column
                faces.append((a, (row + 1) * segments + column, (row + 1) * segments + nxt, row * segments + nxt))
        skinned_mesh(f"{side} billowing trouser", vertices, faces, rig, weights, cloth)

    vertices, faces, weights = [], [], []
    sash_rows = 15
    for row in range(sash_rows):
        t = row / (sash_rows - 1)
        z = .93 + t * .17 + sin(t * pi) * .012
        for column in range(segments):
            angle = column / segments * 2 * pi
            fold = sin(angle * 5 + t * 4) * .009 + max(0, sin(angle * 2 - t * 5)) ** 4 * .014
            taper = .225 + (1 - t) * .018
            vertices.append((cos(angle) * (taper + fold), sin(angle) * (.168 + fold), z))
            weights.append([("pelvis", 1.0)])
    for row in range(sash_rows - 1):
        for column in range(segments):
            nxt = (column + 1) % segments
            a = row * segments + column
            faces.append((a, row * segments + nxt, (row + 1) * segments + nxt, (row + 1) * segments + column))
    skinned_mesh("Overlapping wrapped sash", vertices, faces, rig, weights, cloth)


def hood(rig, cloth):
    columns, rows = 48, 50
    vertices, faces, weights = [], [], []
    for row in range(rows):
        t = row / (rows - 1)
        z = 1.40 + t * .455
        dome = max(0, 1 - (max(0, z - 1.69) / .165) ** 2) ** .5
        rx = .155 * dome + .035 * max(0, (1.57 - z) / .17)
        ry = rx * .86
        gap = 39 * max(0, 1 - (max(0, z - 1.68) / .105) ** 2) ** .5
        for column in range(columns):
            angle = (gap + column / (columns - 1) * (360 - gap * 2)) / 180 * pi
            fold = sin(column * 1.35 + row * .32) * .007 * sin(t * pi)
            x = sin(angle) * (rx + fold)
            y = -cos(angle) * (ry + fold) + .025 - (.025 * sin(t * pi) if column in (0, columns - 1) else 0)
            vertices.append((x, y, z))
            neck = max(0, 1 - t * 2)
            weights.append([("neck", neck), ("head", 1 - neck)])
    for row in range(rows - 1):
        for column in range(columns - 1):
            a = row * columns + column
            faces.append((a, a + 1, a + 1 + columns, a + columns))
    skinned_mesh("Deep overhanging hood", vertices, faces, rig, weights, cloth)


def layered_collar(rig, cloth):
    segments, rows = 48, 13
    vertices, faces, weights = [], [], []
    for row in range(rows):
        t = row / (rows - 1)
        z = 1.47 + t * .14
        for column in range(segments):
            angle = column / segments * 2 * pi
            front = max(0, -sin(angle))
            ridge = sin(t * pi * 3) * .012 + sin(angle * 6 + t * 8) * .005
            rx = .185 - t * .035 + ridge
            ry = .145 - t * .025 + ridge
            vertices.append((
                cos(angle) * rx,
                sin(angle) * ry - front * (1 - t) * .025,
                z - front * (1 - t) * .055,
            ))
            weights.append([("chest", 1 - t), ("neck", t)])
    for row in range(rows - 1):
        for column in range(segments):
            nxt = (column + 1) % segments
            a = row * segments + column
            faces.append((a, row * segments + nxt, (row + 1) * segments + nxt, (row + 1) * segments + column))
    skinned_mesh("Layered draped collar folds", vertices, faces, rig, weights, cloth)


def rebuild_intro(rig):
    old = bpy.data.actions.get("intro")
    if old:
        bpy.data.actions.remove(old)
    action = bpy.data.actions.new("intro")
    action.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = action
    bones = rig.pose.bones
    animated = ["chest", "head", "upper_arm.R", "forearm.R", "hand.R"]
    for bone_name in animated:
        bones[bone_name].rotation_mode = "XYZ"
    poses = {0: {}, 12: {"chest": (0, .06, -.04), "head": (.04, .08, -.04), "upper_arm.R": (.15, .35, 1.30), "forearm.R": (.2, .2, 1.05)}, 22: {"hand.R": (0, 0, -.38)}, 32: {"hand.R": (0, 0, .34)}, 42: {"hand.R": (0, 0, -.26)}, 58: {bone: (0, 0, 0) for bone in animated}}
    current = {bone: (0, 0, 0) for bone in animated}
    for frame, values in poses.items():
        current.update(values)
        for bone_name, rotation in current.items():
            bones[bone_name].rotation_euler = rotation
            bones[bone_name].keyframe_insert("rotation_euler", frame=frame, group=bone_name)
    rig.animation_data.action = None


def rebuild_idle(rig):
    old = bpy.data.actions.get("idle")
    if old:
        bpy.data.actions.remove(old)
    action = bpy.data.actions.new("idle")
    action.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = action
    bones = rig.pose.bones
    base = {
        "chest": (.018, 0, .025),
        "head": (-.025, .02, -.018),
        "upper_arm.L": (.015, -.04, -.09),
        "forearm.L": (.02, 0, -.04),
        "upper_arm.R": (-.015, .04, .09),
        "forearm.R": (-.02, 0, .04),
        "thigh.L": (0, .045, -.06),
        "thigh.R": (0, -.045, .06),
        "foot.L": (0, 0, -.20),
        "foot.R": (0, 0, .20),
    }
    for bone_name in base:
        bones[bone_name].rotation_mode = "XYZ"
    for frame, breath in ((0, 0), (48, 1), (96, 0)):
        for bone_name, rotation in base.items():
            value = list(rotation)
            if bone_name == "chest":
                value[0] += breath * .025
            if bone_name == "head":
                value[2] += breath * .018
            bones[bone_name].rotation_euler = value
            bones[bone_name].keyframe_insert("rotation_euler", frame=frame, group=bone_name)
    action.use_cyclic = True
    rig.animation_data.action = None


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(INPUT))
    rig = bpy.data.objects["HoodedRobotRig"]
    mint = bpy.data.materials.get("Restrained mint emission")
    if mint and mint.use_nodes:
        shader = mint.node_tree.nodes.get("Principled BSDF")
        if shader:
            shader.inputs["Emission Strength"].default_value = 12.0
    cloth = material("Graphite woven cloth", (.032, .038, .04), roughness=.88)
    armor = material("Smoked titanium", (.065, .082, .088), metallic=.76, roughness=.34)
    inset = emissive_material("Restrained inset mint", (.01, .5, .3), strength=1.0)
    remove_words = ("draped continuous tunic", "draped diagonal wrap", "draped four panel coat", "draped open hood", "continuous wrapped", "tapered cloth sleeve", "articulated forearm", "brow armor", "cheek armor", "angular thigh shell")
    for obj in list(bpy.context.scene.objects):
        if obj.type == "MESH" and any(word in obj.name.lower() for word in remove_words):
            bpy.data.objects.remove(obj, do_unlink=True)
    torso(rig, cloth)
    trousers_and_sash(rig, cloth)
    hood(rig, cloth)
    layered_collar(rig, cloth)
    tube("L fitted sleeve", (.25, 0, 1.45), (.36, 0, 1.17), (.14, .105), rig, "upper_arm.L", cloth, rings=12, rounded_start=True)
    tube("R fitted sleeve", (-.25, 0, 1.45), (-.36, 0, 1.17), (.14, .105), rig, "upper_arm.R", cloth, rings=12, rounded_start=True)
    tube("L rounded forearm", (.36, 0, 1.17), (.38, -.01, .91), (.09, .07), rig, "forearm.L", armor, ripple=.0)
    tube("R rounded forearm", (-.36, 0, 1.17), (-.38, -.01, .91), (.09, .07), rig, "forearm.R", armor, ripple=.0)
    shoulder_joint("L rounded shoulder", (.275, 0, 1.43), rig, "upper_arm.L", cloth)
    shoulder_joint("R rounded shoulder", (-.275, 0, 1.43), rig, "upper_arm.R", cloth)
    tube("L elbow cuff", (.345, 0, 1.22), (.37, 0, 1.12), (.115, .105), rig, "forearm.L", armor, rings=5, ripple=.0)
    tube("R elbow cuff", (-.345, 0, 1.22), (-.37, 0, 1.12), (.115, .105), rig, "forearm.R", armor, rings=5, ripple=.0)
    inset_strip("L wrist mint inset", [(.36, -.082, 1.10), (.38, -.078, .96)], .007, rig, "forearm.L", inset)
    inset_strip("R wrist mint inset", [(-.36, -.082, 1.10), (-.38, -.078, .96)], .007, rig, "forearm.R", inset)
    inset_strip("L shin mint inset", [(.13, -.081, .47), (.13, -.068, .20)], .008, rig, "shin.L", inset)
    inset_strip("R shin mint inset", [(-.13, -.081, .47), (-.13, -.068, .20)], .008, rig, "shin.R", inset)
    cowl = bpy.data.objects.get("Offline draped shoulder cowl")
    if cowl:
        for vertex in cowl.data.vertices:
            vertex.co.z -= .065
    rebuild_intro(rig)
    rebuild_idle(rig)
    rig.scale.x = .82
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_animations=True, export_cameras=False, export_lights=False, export_yup=True)


if __name__ == "__main__":
    main()
