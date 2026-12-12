# Refined hero asset

`hooded-robot-refined.blend` is the editable source for the `/secrets` hero. The runtime export is `public/secrets/models/hooded-robot-refined.glb`.

Regenerate both files with Blender 4.5.17 from the repository root:

```sh
blender --background --python tools/secrets/refine_character.py
```

The generator imports `public/secrets/models/hooded-robot.glb`, rebuilds the character geometry and authored `intro`/`idle` actions, saves the editable `.blend`, and exports the runtime GLB. Keep the Blender source and generator in sync with the exported model.
