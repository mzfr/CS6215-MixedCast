// Harness for candidate ogre-0010.
// Route R1: Bone (OgreSkeleton.cpp:143) reaches static_cast<SceneNode*>(parent)
// in SceneNode::setParent (OgreSceneNode.cpp:68) via public Node::addChild.
#include "OgreRoot.h"
#include "OgreSceneManager.h"
#include "OgreSceneNode.h"
#include "OgreSkeleton.h"
#include "OgreBone.h"
#include "OgreSkeletonManager.h"
#include <cstdio>

int main()
{
    Ogre::Root root("", ""); // no plugins needed
    Ogre::SceneManager* smgr = root.createSceneManager();

    // Compatible source (sanity): SceneNode under SceneNode.
    Ogre::SceneNode* nodeA = smgr->createSceneNode();
    Ogre::SceneNode* nodeB = nodeA->createChildSceneNode();
    std::printf("compatible SceneNode child: ok\n");

    // Incompatible route: Bone allocated via Skeleton::createBone,
    // then attached as parent of a SceneNode via public Node::addChild.
    Ogre::SkeletonPtr skelPtr = Ogre::SkeletonManager::getSingleton().create("harness", "General");
    Ogre::Skeleton* skel = skelPtr.get();
    Ogre::Bone* bone = skel->createBone(0);
    std::printf("Bone allocated at %p\n", (void*)bone);

    Ogre::SceneNode* nodeC = smgr->createSceneNode();
    bone->addChild(nodeC); // child->setParent(this) with this == Bone
    std::printf("survived bone->addChild(sceneNode) -- no vptr error\n");
    return 0;
}
