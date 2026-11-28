// Harness for candidate ogre-0008, route r3:
// VertexAnimationTrack::createVertexMorphKeyFrame casts createKeyFrame() to
// VertexMorphKeyFrame*; with mAnimationType == VAT_POSE the impl returns a
// VertexPoseKeyFrame. With OGRE_ASSERT_MODE=0 + NDEBUG, OgreAssert is compiled
// out, so the invalid static_cast executes. Built with -fsanitize=undefined,vptr.
#include "OgreAnimationTrack.h"
#include "OgreRoot.h"
#include <cstdio>

using namespace Ogre;

int main()
{
    Root root("harness.log"); // needed for some statics; tracks don't need rendersystem
    Animation* anim = new Animation("test", 10.0f);
    // Construct the track exactly as Animation::createVertexTrack does, but
    // with VAT_POSE (as parsed from an untrusted mesh file), then call the
    // morph entry point exactly as MeshSerializerImpl::readMorphKeyFrame does.
    VertexAnimationTrack* track = new VertexAnimationTrack(anim, 0, VAT_POSE);
    printf("calling createVertexMorphKeyFrame on VAT_POSE track...\n");
    VertexMorphKeyFrame* kf = track->createVertexMorphKeyFrame(0.0f);
    printf("no exception: got kf=%p, dynamic type confusion occurred\n", (void*)kf);
    return 0;
}
