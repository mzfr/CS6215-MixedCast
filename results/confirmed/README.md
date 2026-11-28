# Accepted sanitizer confirmations

Each directory contains the preserved harness source, independent post-run UBSan stderr/stdout, and exit status for one accepted OGRE finding. Executable binaries and instrumented OGRE builds are omitted.

All three independent reruns exited 1 with the expected UBSan/vptr report:

| Candidate | Dynamic object | Cast target | Sink |
|---|---|---|---|
| `ogre-0008` | `VertexPoseKeyFrame` | `VertexMorphKeyFrame` | `OgreAnimationTrack.cpp:704` |
| `ogre-0009` | `VertexMorphKeyFrame` | `VertexPoseKeyFrame` | `OgreAnimationTrack.cpp:710` |
| `ogre-0010` | `Bone` | `SceneNode` | `OgreSceneNode.cpp:68` |

Rebuild and rerun them with:

```sh
docker build -f reproduction/ogre/Dockerfile -t mixedcast-ogre-confirm .
docker run --rm mixedcast-ogre-confirm
```
