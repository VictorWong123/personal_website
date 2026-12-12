const finalPoseActions = new Set(['arrive', 'intro', 'sit', 'stand', 'turnLeft', 'turnRight']);

export const getReducedMotionSampleTime = (actionName, duration) => (
    finalPoseActions.has(actionName) ? duration : 0
);
