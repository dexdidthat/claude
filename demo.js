/*
  Muscle Man: a 2D stick figure that shows how each exercise moves.
  Plain SVG, no dependencies. Each movement is a start pose and an end pose;
  the figure eases between them in a loop. Limbs are solved from where the
  hands and feet should be (two-bone IK), so poses stay short to write.

  Pose fields (figure faces right, ground at y = 186):
    hip [x,y]       hip position
    t               torso angle in degrees: 0 upright, + leans forward, -90 lying with head left
    sh [x,y]        optional: aim the torso at this point instead of using t
    up              optional: shoulders lift by this much (shrugs)
    hand / handS    hand target, absolute or relative to the shoulder
    hand2 / handS2  the other hand (defaults: same as hand; mirrored in front view)
    foot / footH    foot target, absolute or relative to the hip
    foot2 / footH2  the other foot
    toe [x,y]       optional fixed toe (calf raises)
    eb, kb          elbow / knee bend side (+1 or -1)
    front           true: seen from the front, limbs mirror left and right
*/
(function () {
  const L = { torso: 50, neck: 16, head: 8.5, up: 28, fore: 26, thigh: 38, shin: 36 };
  const G = 186;
  const rad = (d) => (d * Math.PI) / 180;
  const dir = (deg, len) => [Math.sin(rad(deg)) * len, -Math.cos(rad(deg)) * len];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];

  // Two-bone IK: from root toward target with segment lengths a, b.
  function ik(root, target, a, b, bend) {
    const dx = target[0] - root[0], dy = target[1] - root[1];
    const d = Math.hypot(dx, dy) || 0.001;
    const dc = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, d));
    const ux = dx / d, uy = dy / d;
    const x = (a * a - b * b + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, a * a - x * x));
    return [[root[0] + ux * x - uy * h * bend, root[1] + uy * x + ux * h * bend], [root[0] + ux * dc, root[1] + uy * dc]];
  }

  // Shorthand for common pieces.
  const STAND = { hip: [100, 114], t: 2, foot: [104, 186] };
  const SEAT = { hip: [92, 148], t: -4, foot: [128, 186] };
  const LIE = { hip: [112, 150], t: -90, foot: [146, 186] };
  const P = (...parts) => Object.assign({ eb: 1, kb: -1 }, ...parts);
  const benchFlat = ['rect', 36, 154, 96, 6];
  const benchLegs = ['line', 50, 160, 50, 186];
  const benchLegs2 = ['line', 120, 160, 120, 186];
  const seat = (x = 92, y = 152) => [['rect', x - 22, y, 40, 5], ['line', x - 22, y + 2, x - 30, y - 50], ['line', x, y + 5, x, 186]];
  const flat = [benchFlat, benchLegs, benchLegs2];
  const pullbar = [['line', 64, 26, 136, 26], ['line', 66, 26, 66, 8], ['line', 134, 26, 134, 8]];

  const M = {
    squat: { cue: 'Sit back and down, chest up, knees track over toes. Drive up through mid-foot.', props: [['bar']],
      a: P(STAND, { t: 8, handS: [-6, 4], eb: -1 }), b: P(STAND, { hip: [78, 150], t: 38, handS: [-6, 4], eb: -1 }) },
    frontsquat: { cue: 'Elbows high, torso tall. Sit straight down between your heels.', props: [['bar']],
      a: P(STAND, { t: 4, handS: [12, 2] }), b: P(STAND, { hip: [82, 152], t: 24, handS: [12, 2] }) },
    goblet: { cue: 'Hold the weight at your chest, sit between your knees, stand tall.', props: [['db']],
      a: P(STAND, { t: 4, handS: [16, 14] }), b: P(STAND, { hip: [82, 152], t: 26, handS: [16, 14] }) },
    legpress: { cue: 'Lower until your knees come toward your chest, then press without locking out.', props: [['rect', 26, 150, 66, 5], ['line', 28, 150, 22, 112], ['plateFoot']],
      a: P({ hip: [78, 150], t: -62, foot: [118, 120], hand: [82, 156] }), b: P({ hip: [78, 150], t: -62, foot: [132, 103], hand: [82, 156] }) },
    legpresscalf: { cue: 'Balls of your feet on the plate. Push all the way up through your toes, then stretch.', props: [['rect', 26, 150, 66, 5], ['line', 28, 150, 22, 112], ['plateFoot']],
      a: P({ hip: [78, 150], t: -62, foot: [128, 107], hand: [82, 156] }), b: P({ hip: [78, 150], t: -62, foot: [133, 102], hand: [82, 156] }) },
    hinge: { cue: 'Soft knees, push your hips back, bar close to your legs. Stand up by squeezing your glutes.', props: [['bar']],
      a: P(STAND, { handS: [2, 54] }), b: P(STAND, { hip: [76, 120], t: 68, handS: [-10, 52] }) },
    dbrdl: { cue: 'Hips back, dumbbells slide down your thighs, flat back. Squeeze glutes to stand.', props: [['db']],
      a: P(STAND, { handS: [2, 54] }), b: P(STAND, { hip: [76, 120], t: 68, handS: [-10, 52] }) },
    deadlift: { cue: 'Bar over mid-foot, flat back, push the floor away and stand tall.', props: [['bar']],
      a: P(STAND, { hip: [78, 146], t: 58, handS: [-10, 54] }), b: P(STAND, { handS: [2, 54] }) },
    pullthrough: { cue: 'Face away from the cable, hinge back, then snap your hips forward.', props: [['cable', 6, 182]],
      a: P(STAND, { handS: [-4, 52] }), b: P(STAND, { hip: [76, 120], t: 68, handS: [-30, 46] }) },
    hipthrust: { cue: 'Shoulders on the bench, chin tucked. Drive hips up until your body is flat, squeeze.', props: [['rect', 14, 144, 42, 6], ['line', 30, 150, 30, 186], ['bar']],
      a: P({ hip: [100, 170], sh: [52, 142], foot: [132, 186], hand: [100, 165] }), b: P({ hip: [100, 136], sh: [52, 142], foot: [132, 186], hand: [100, 131] }) },
    glutebridge: { cue: 'Feet flat, push through your heels and lift your hips. Pause at the top.', props: [['bar']],
      a: P({ hip: [98, 180], sh: [50, 180], foot: [130, 186], hand: [98, 176] }), b: P({ hip: [98, 158], sh: [50, 180], foot: [130, 186], hand: [98, 154] }) },
    kickback: { cue: 'Brace on the machine and kick one leg straight back. Squeeze the glute, no swinging.', props: [['line', 150, 186, 150, 40], ['cable', 150, 180, 'foot2']],
      a: P(STAND, { t: 18, hand: [150, 92], foot2: [102, 186] }), b: P(STAND, { t: 18, hand: [150, 92], foot2: [48, 152] }) },
    lunge: { cue: 'Long step, drop your back knee toward the floor, front knee over the ankle.', props: [['db']],
      a: P(STAND, { hip: [96, 118], foot: [124, 186], foot2: [66, 186], handS: [0, 54] }), b: P(STAND, { hip: [94, 152], foot: [124, 186], foot2: [66, 186], handS: [0, 54] }) },
    bulgarian: { cue: 'Back foot on the bench. Drop straight down, most weight on the front leg.', props: [['rect', 22, 150, 46, 6], ['line', 45, 156, 45, 186], ['db']],
      a: P(STAND, { hip: [94, 116], foot: [122, 186], foot2: [56, 149], handS: [0, 54] }), b: P(STAND, { hip: [90, 148], foot: [122, 186], foot2: [56, 149], handS: [0, 54] }) },
    stepup: { cue: 'Whole foot on the box, push through that heel to stand up. Control the way down.', props: [['rect', 112, 150, 52, 36], ['db']],
      a: P(STAND, { hip: [96, 114], t: 14, foot: [128, 150], foot2: [94, 186], handS: [0, 54] }), b: P(STAND, { hip: [124, 80], t: 4, foot: [128, 150], foot2: [118, 150], handS: [0, 54] }) },
    legext: { cue: 'Straighten your legs fully, squeeze the quads, lower slowly.', props: seat(92, 152),
      a: P(SEAT, { foot: [116, 182], hand: [90, 156] }), b: P(SEAT, { foot: [160, 140], hand: [90, 156] }) },
    singlelegext: { cue: 'One leg at a time. Straighten fully, squeeze, lower slowly.', props: seat(92, 152),
      a: P(SEAT, { foot: [116, 182], foot2: [116, 182], hand: [90, 156] }), b: P(SEAT, { foot: [160, 140], foot2: [116, 182], hand: [90, 156] }) },
    seatedcurl: { cue: 'Pull your heels down and back under the seat, then let them up slowly.', props: seat(92, 152),
      a: P(SEAT, { foot: [160, 140], hand: [90, 156] }), b: P(SEAT, { foot: [112, 184], hand: [90, 156] }) },
    lyingcurl: { cue: 'Hips pressed into the pad. Curl your heels to your glutes, lower slowly.', props: [['rect', 30, 156, 120, 6], ['line', 60, 162, 60, 186], ['line', 130, 162, 130, 186]],
      a: P({ hip: [100, 150], t: -90, foot: [172, 152], hand: [34, 160], kb: 1 }), b: P({ hip: [100, 150], t: -90, foot: [128, 112], hand: [34, 160], kb: 1 }) },
    nordic: { cue: 'Ankles locked, body straight from knees to head. Lower as slowly as you can.', props: [],
      a: P({ hip: [100, 140], t: 0, foot: [62, 184], handS: [16, 30] }), b: P({ hip: [132, 161], t: 62, foot: [62, 184], handS: [30, 20] }) },
    sissy: { cue: 'Up on your toes, lean back and let your knees travel forward. Hold something for balance.', props: [['line', 160, 186, 160, 60]],
      a: P(STAND, { hand: [160, 90] }), b: P(STAND, { hip: [112, 152], t: -28, foot: [96, 186], hand: [160, 100] }) },
    calf: { cue: 'Rise as high as you can onto your toes, pause, lower into a full stretch.', props: [['bar']],
      a: P(STAND, { foot: [102, 186], toe: [114, 186], handS: [-6, 4], eb: -1 }), b: P(STAND, { hip: [100, 104], foot: [102, 174], toe: [114, 186], handS: [-6, 4], eb: -1 }) },
    singlecalf: { cue: 'One foot, hold the dumbbell on the same side. Full rise, full stretch.', props: [['db']],
      a: P(STAND, { foot: [102, 186], toe: [114, 186], footH2: [-30, 62], handS: [0, 54] }), b: P(STAND, { hip: [100, 104], foot: [102, 174], toe: [114, 186], footH2: [-30, 62], handS: [0, 54] }) },
    seatedcalf: { cue: 'Pad on your knees. Push up onto your toes, pause, then lower all the way.', props: seat(90, 150).concat([['line', 112, 136, 140, 136]]),
      a: P(SEAT, { hip: [90, 146], foot: [124, 186], toe: [136, 186], hand: [118, 140] }), b: P(SEAT, { hip: [90, 146], foot: [124, 175], toe: [136, 186], hand: [118, 140] }) },
    adductor: { cue: 'Sit tall and squeeze your legs together, then let them open slowly.', props: [['rect', 76, 148, 48, 5]],
      a: P({ front: true, hip: [100, 144], t: 0, foot: [56, 184], kb: 1, handS: [-2, 50] }), b: P({ front: true, hip: [100, 144], t: 0, foot: [90, 184], kb: 1, handS: [-2, 50] }) },
    copenhagen: { cue: 'Top foot on the bench, elbow under your shoulder. Lift your hips into a straight line.', props: [['rect', 140, 140, 50, 6], ['line', 165, 146, 165, 186]],
      a: P({ hip: [100, 176], sh: [50, 160], foot: [158, 140], foot2: [150, 182], hand: [68, 184] }), b: P({ hip: [104, 156], sh: [50, 160], foot: [158, 140], foot2: [150, 168], hand: [68, 184] }) },

    bench: { cue: 'Shoulder blades pinned, feet planted. Lower to mid-chest, press back up.', props: [...flat, ['bar']],
      a: P(LIE, { hand: [62, 96] }), b: P(LIE, { hand: [66, 140] }) },
    dbbench: { cue: 'Lower the dumbbells to the sides of your chest, press up and slightly in.', props: [...flat, ['db']],
      a: P(LIE, { hand: [62, 96] }), b: P(LIE, { hand: [70, 140] }) },
    incline: { cue: 'Bench at about 30°. Lower to your upper chest, press up over your shoulders.', props: [['line', 126, 156, 52, 112], ['line', 120, 158, 120, 186], ['bar']],
      a: P(LIE, { t: -58, hand: [72, 70] }), b: P(LIE, { t: -58, hand: [78, 114] }) },
    dbincline: { cue: 'Bench at about 30°. Lower the dumbbells beside your upper chest, press up.', props: [['line', 126, 156, 52, 112], ['line', 120, 158, 120, 186], ['db']],
      a: P(LIE, { t: -58, hand: [72, 70] }), b: P(LIE, { t: -58, hand: [80, 114] }) },
    chestpress: { cue: 'Sit tall, handles at chest height. Press forward, return under control.', props: [...seat(92, 152), ['hbar']],
      a: P(SEAT, { handS: [14, 8] }), b: P(SEAT, { handS: [52, 4] }) },
    dips: { cue: 'Lean forward slightly, lower until your upper arms are level, press back up.', props: [['line', 92, 108, 122, 108], ['line', 120, 108, 120, 186]],
      a: P({ hip: [98, 104], t: 6, hand: [104, 108], footH: [-16, 62] }), b: P({ hip: [94, 128], t: 18, hand: [104, 108], footH: [-16, 62] }) },
    fly: { cue: 'Slight bend in the elbows, open wide, then hug the handles together in front of you.', props: [['cable', 8, 40]],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [42, 70], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [94, 86], eb: -1 }) },
    dbfly: { cue: 'Slight bend in the elbows, open wide, then bring the weights together over your chest.', props: [['db']],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [42, 74], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [94, 40], eb: -1 }) },
    lowhighfly: { cue: 'Cables low. Sweep your hands up and together to upper-chest height.', props: [['cable', 8, 180]],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [54, 128], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [86, 186], hand: [94, 70], eb: -1 }) },

    ohp: { cue: 'Squeeze glutes, press straight overhead, move your head through at the top.', props: [['bar']],
      a: P(STAND, { t: -2, handS: [10, 0] }), b: P(STAND, { t: -2, handS: [2, -52] }) },
    seatedpress: { cue: 'Back against the pad. Press up until your arms are straight, lower to ear height.', props: [...seat(92, 152), ['db']],
      a: P(SEAT, { handS: [10, 0] }), b: P(SEAT, { handS: [2, -52] }) },
    lateral: { cue: 'Lead with the elbows, raise to shoulder height, lower slowly.', props: [['db']],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [84, 118], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [40, 66], eb: -1 }) },
    cablelateral: { cue: 'Cable low and across your body. Raise out to shoulder height, lower slowly.', props: [['cable', 120, 184, 'one']],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [92, 120], hand2: [118, 140], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [40, 66], hand2: [118, 140], eb: -1 }) },
    reversefly: { cue: 'Arms slightly bent, pull them out wide and squeeze your shoulder blades.', props: [],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [94, 84], eb: -1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [88, 186], hand: [38, 70], eb: -1 }) },
    facepull: { cue: 'Rope at face height. Pull toward your eyes, elbows high and wide.', props: [['cable', 196, 46]],
      a: P(STAND, { t: -4, handS: [50, -4] }), b: P(STAND, { t: -4, handS: [6, -16], eb: -1 }) },

    pushdown: { cue: 'Elbows pinned to your sides. Push down until your arms are straight.', props: [['cable', 130, 12]],
      a: P(STAND, { t: 10, handS: [24, 12] }), b: P(STAND, { t: 10, handS: [8, 54] }) },
    overheadext: { cue: 'Face away from the cable, elbows by your head. Straighten your arms forward and up.', props: [['cable', 40, 176]],
      a: P(STAND, { t: 26, foot: [114, 186], foot2: [80, 186], handS: [-10, -6] }), b: P(STAND, { t: 26, foot: [114, 186], foot2: [80, 186], handS: [32, -42] }) },
    skull: { cue: 'Upper arms still. Bend only at the elbows to bring the bar to your forehead.', props: [...flat, ['bar']],
      a: P(LIE, { hand: [62, 96] }), b: P(LIE, { hand: [42, 134] }) },

    pullup: { cue: 'Start from a dead hang. Pull your chest to the bar, lower all the way.', props: pullbar,
      a: P({ hip: [100, 124], t: 0, hand: [100, 26], footH: [-14, 56] }), b: P({ hip: [98, 92], t: -6, hand: [100, 26], footH: [-14, 56] }) },
    pulldown: { cue: 'Lean back slightly, pull the bar to your upper chest, elbows down.', props: [...seat(96, 154), ['line', 116, 140, 136, 140], ['cable', 104, 4], ['hbar']],
      a: P(SEAT, { hip: [96, 150], t: -8, handS: [6, -52] }), b: P(SEAT, { hip: [96, 150], t: -8, handS: [12, -4] }) },
    row: { cue: 'Hinge to about 45°, flat back. Pull the bar to your belly, lower with control.', props: [['bar']],
      a: P(STAND, { hip: [84, 116], t: 58, handS: [-4, 54] }), b: P(STAND, { hip: [84, 116], t: 58, handS: [-24, 30] }) },
    dbrow: { cue: 'Hand and knee on the bench. Pull the dumbbell to your hip, elbow close.', props: [['rect', 120, 140, 70, 6], ['line', 180, 146, 180, 186], ['db']],
      a: P(STAND, { hip: [94, 114], t: 74, hand2: [158, 140], handS: [-2, 52] }), b: P(STAND, { hip: [94, 114], t: 74, hand2: [158, 140], handS: [-24, 22] }) },
    chestrow: { cue: 'Chest on the pad. Pull your elbows back past your body, squeeze.', props: [['line', 104, 128, 150, 76], ['line', 120, 120, 120, 186]],
      a: P(STAND, { hip: [96, 120], t: 40, handS: [8, 52] }), b: P(STAND, { hip: [96, 120], t: 40, handS: [-20, 30] }) },
    cablerow: { cue: 'Sit tall, pull the handle to your belly, shoulders back. Arms long on the way out.', props: [['rect', 60, 152, 44, 5], ['cable', 200, 166], ['line', 150, 186, 150, 160]],
      a: P({ hip: [80, 150], t: -2, foot: [146, 176], handS: [52, 8] }), b: P({ hip: [80, 150], t: -6, foot: [146, 176], handS: [10, 26] }) },
    shrug: { cue: 'Arms straight. Lift your shoulders to your ears, pause, lower.', props: [['db']],
      a: P(STAND, { handS: [2, 54] }), b: P(STAND, { up: 8, handS: [2, 54] }) },
    barshrug: { cue: 'Arms straight. Lift your shoulders to your ears, pause, lower.', props: [['bar']],
      a: P(STAND, { handS: [4, 54] }), b: P(STAND, { up: 8, handS: [4, 54] }) },

    curl: { cue: 'Elbows at your sides. Curl up, squeeze, lower all the way.', props: [['bar']],
      a: P(STAND, { handS: [4, 54] }), b: P(STAND, { handS: [20, 8] }) },
    dbcurl: { cue: 'Elbows at your sides. Curl up, squeeze, lower all the way.', props: [['db']],
      a: P(STAND, { handS: [4, 54] }), b: P(STAND, { handS: [20, 8] }) },
    cablecurl: { cue: 'Elbows at your sides. Curl the handle up, squeeze, lower slowly.', props: [['cable', 120, 184]],
      a: P(STAND, { handS: [4, 54] }), b: P(STAND, { handS: [20, 8] }) },
    inclinecurl: { cue: 'Lie back on an incline, arms hanging. Curl without moving your elbows.', props: [['line', 100, 152, 60, 70], ['rect', 76, 152, 40, 5], ['db']],
      a: P(SEAT, { t: -28, handS: [2, 54] }), b: P(SEAT, { t: -28, handS: [22, 12] }) },
    preacher: { cue: 'Upper arms flat on the pad. Curl up, lower until your arms are nearly straight.', props: [...seat(96, 152), ['line', 104, 110, 132, 134], ['bar']],
      a: P(SEAT, { hip: [96, 148], t: 8, handS: [38, 38] }), b: P(SEAT, { hip: [96, 148], t: 8, handS: [28, -4] }) },

    crunch: { cue: 'Kneel, rope by your head. Curl your ribs toward your hips, don\'t sit back.', props: [['cable', 150, 6]],
      a: P({ hip: [100, 140], t: 20, foot: [62, 184], handS: [10, -6] }), b: P({ hip: [100, 140], t: 82, foot: [62, 184], handS: [10, -6] }) },
    legraise: { cue: 'Hang still. Raise your legs to hip height or higher, lower slowly.', props: pullbar,
      a: P({ hip: [100, 124], t: 0, hand: [100, 26], footH: [2, 58] }), b: P({ hip: [100, 124], t: -6, hand: [100, 26], footH: [66, -4] }) },
    abwheel: { cue: 'Brace hard, roll out as far as you can with a flat back, pull back in.', props: [['wheel']],
      a: P({ hip: [96, 142], t: 60, foot: [62, 184], hand: [136, 176] }), b: P({ hip: [110, 158], t: 82, foot: [62, 184], hand: [196, 176] }) },
    declinecrunch: { cue: 'Feet hooked, curl up until your chest is over your hips, lower with control.', props: [['line', 30, 172, 166, 128], ['line', 100, 152, 100, 186]],
      a: P({ hip: [120, 136], t: -108, foot: [158, 118], handS: [6, -6] }), b: P({ hip: [120, 136], t: -32, foot: [158, 118], handS: [6, -6] }) },
    woodchop: { cue: 'Arms long, rotate from your trunk. Chop from high to low across your body.', props: [['cable', 196, 20, 'one']],
      a: P({ front: true, hip: [100, 116], t: 0, foot: [80, 186], hand: [150, 44], hand2: [150, 44], eb: 1 }), b: P({ front: true, hip: [100, 116], t: 0, foot: [80, 186], hand: [62, 150], hand2: [62, 150], eb: 1 }) },
    pallof: { cue: 'Stand side-on to the cable. Press straight out and don\'t let it twist you.', props: [['cable', 196, 90], ['hbar']],
      a: P(STAND, { handS: [16, 16] }), b: P(STAND, { handS: [52, 14] }) },

    generic: { cue: 'Slow and controlled: full range, steady breathing, stop a rep or two before form breaks.', props: [],
      a: P(STAND, { handS: [6, 50] }), b: P(STAND, { hip: [86, 140], t: 24, handS: [48, 6] }) },
  };

  // Every exercise the app ships with gets its own movement.
  const BY_NAME = {
    'Back Squat': 'squat', 'Hack Squat': 'squat', 'Smith Machine Squat': 'squat', 'Front Squat': 'frontsquat', 'Goblet Squat': 'goblet',
    'Romanian Deadlift': 'hinge', 'Stiff-Leg Deadlift': 'hinge', 'Smith Machine RDL': 'hinge', Deadlift: 'deadlift', 'Dumbbell RDL': 'dbrdl', 'Cable Pull-Through': 'pullthrough',
    'Hip Thrust': 'hipthrust', 'Glute Bridge': 'glutebridge', 'Cable Kickback': 'kickback',
    'Leg Press': 'legpress', 'Bulgarian Split Squat': 'bulgarian', 'Walking Lunge': 'lunge', 'Step-Up': 'stepup',
    'Lying Leg Curl': 'lyingcurl', 'Seated Leg Curl': 'seatedcurl', 'Nordic Curl': 'nordic',
    'Leg Extension': 'legext', 'Single-Leg Extension': 'singlelegext', 'Sissy Squat': 'sissy',
    'Adductor Machine': 'adductor', 'Copenhagen Plank': 'copenhagen',
    'Standing Calf Raise': 'calf', 'Seated Calf Raise': 'seatedcalf', 'Leg Press Calf Raise': 'legpresscalf', 'Single-Leg Calf Raise': 'singlecalf',
    'Barbell Bench Press': 'bench', 'Smith Machine Bench Press': 'bench', 'Close-Grip Bench Press': 'bench', 'Dumbbell Bench Press': 'dbbench', 'Machine Chest Press': 'chestpress',
    'Incline Barbell Bench': 'incline', 'Incline Smith Press': 'incline', 'Incline Machine Press': 'incline', 'Incline Dumbbell Press': 'dbincline',
    'Cable Fly': 'fly', 'Pec Deck': 'fly', 'Dumbbell Fly': 'dbfly', 'Low-to-High Cable Fly': 'lowhighfly', Dips: 'dips',
    'Overhead Press': 'ohp', 'Seated DB Shoulder Press': 'seatedpress', 'Machine Shoulder Press': 'seatedpress', 'Arnold Press': 'seatedpress',
    'Lateral Raise': 'lateral', 'Machine Lateral Raise': 'lateral', 'Lean-Away Lateral Raise': 'cablelateral', 'Cable Lateral Raise': 'cablelateral',
    'Face Pull': 'facepull', 'Reverse Pec Deck': 'reversefly', 'Rear Delt Fly': 'reversefly', 'Cable Rear Delt Fly': 'reversefly',
    'Triceps Pushdown': 'pushdown', 'Rope Pushdown': 'pushdown', 'Single-Arm Cable Extension': 'pushdown', 'Overhead Cable Extension': 'overheadext', 'Skull Crushers': 'skull',
    'Pull-Up': 'pullup', 'Chin-Up': 'pullup', 'Assisted Pull-Up': 'pullup', 'Lat Pulldown': 'pulldown', 'Neutral-Grip Pulldown': 'pulldown', 'Single-Arm Pulldown': 'pulldown',
    'Barbell Row': 'row', 'T-Bar Row': 'row', 'Chest-Supported Row': 'chestrow', 'Machine Row': 'chestrow', 'Seated Cable Row': 'cablerow', 'One-Arm Dumbbell Row': 'dbrow',
    'Barbell Shrug': 'barshrug', 'Dumbbell Shrug': 'shrug', 'Cable Shrug': 'barshrug',
    'Barbell Curl': 'curl', 'EZ-Bar Curl': 'curl', 'Reverse Curl': 'curl', 'Dumbbell Curl': 'dbcurl', 'Hammer Curl': 'dbcurl', 'Cross-Body Hammer Curl': 'dbcurl',
    'Cable Curl': 'cablecurl', 'Incline Dumbbell Curl': 'inclinecurl', 'Preacher Curl': 'preacher',
    'Cable Crunch': 'crunch', 'Hanging Leg Raise': 'legraise', 'Ab Wheel Rollout': 'abwheel', 'Decline Crunch': 'declinecrunch', 'Cable Woodchop': 'woodchop', 'Pallof Press': 'pallof',
  };
  // Exercises people type in themselves: best guess from the name.
  const GUESS = [
    [/leg press/, 'legpress'], [/calf/, 'calf'], [/leg curl|hamstring curl/, 'seatedcurl'], [/leg ext/, 'legext'],
    [/split squat|lunge/, 'lunge'], [/step.?up/, 'stepup'], [/front squat/, 'frontsquat'], [/goblet/, 'goblet'], [/squat/, 'squat'],
    [/deadlift|rdl|good ?morning|hinge/, 'hinge'], [/thrust|bridge/, 'hipthrust'], [/kickback/, 'kickback'],
    [/incline.*(press|bench)/, 'incline'], [/bench|chest press|push.?up/, 'bench'], [/fly|flye|pec/, 'fly'], [/dip/, 'dips'],
    [/face pull|rear/, 'facepull'], [/lateral|side raise/, 'lateral'], [/press/, 'ohp'],
    [/pushdown|push.?down|kickback|tricep|skull|extension/, 'pushdown'],
    [/pull.?up|chin/, 'pullup'], [/pulldown|pull.?down/, 'pulldown'], [/row/, 'row'], [/shrug/, 'shrug'],
    [/curl/, 'curl'], [/leg raise|knee raise/, 'legraise'], [/crunch|sit.?up/, 'crunch'], [/rollout|wheel/, 'abwheel'], [/chop|twist|rotation/, 'woodchop'],
  ];
  function kind(name) {
    if (BY_NAME[name]) return BY_NAME[name];
    const n = String(name || '').toLowerCase();
    const hit = GUESS.find(([re]) => re.test(n));
    return hit ? hit[1] : 'generic';
  }

  const lerp = (a, b, s) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], s)) : typeof a === 'number' ? a + (b - a) * s : a);
  function mix(a, b, s) {
    const o = {};
    for (const k of Object.keys(a)) o[k] = k in b ? lerp(a[k], b[k], s) : a[k];
    return o;
  }

  // Joint positions for a pose.
  function solve(q) {
    const front = !!q.front;
    const hip = q.hip;
    const toward = q.sh ? Math.atan2(q.sh[0] - hip[0], -(q.sh[1] - hip[1])) * 180 / Math.PI : q.t;
    const neck = add(add(hip, dir(toward, L.torso)), [0, -(q.up || 0)]);
    const head = add(neck, dir(toward, L.neck));
    const sL = front ? add(neck, [-11, 3]) : neck, sR = front ? add(neck, [11, 3]) : neck;
    const hL = front ? add(hip, [-7, 0]) : hip, hR = front ? add(hip, [7, 0]) : hip;
    const mirror = (pt) => [2 * hip[0] - pt[0], pt[1]];
    const hand1 = q.hand || add(sL, q.handS || [0, 54]);
    const hand2 = q.hand2 || (q.handS2 && add(sR, q.handS2)) || (front ? (q.hand ? mirror(q.hand) : add(sR, [-(q.handS || [0])[0], (q.handS || [0, 54])[1]])) : hand1);
    const foot1 = q.foot || add(hL, q.footH || [0, 72]);
    const foot2 = q.foot2 || (q.footH2 && add(hR, q.footH2)) || (front ? mirror(foot1) : foot1);
    const eb2 = front ? -q.eb : q.eb, kb2 = front ? -q.kb : q.kb;
    const arm1 = ik(sL, hand1, L.up, L.fore, q.eb), arm2 = ik(sR, hand2, L.up, L.fore, eb2);
    const leg1 = ik(hL, foot1, L.thigh, L.shin, q.kb), leg2 = ik(hR, foot2, L.thigh, L.shin, kb2);
    const toe = (ankle, side) => (q.toe && side === 1 ? q.toe : q.toe && !front && side === 2 && !q.foot2 && !q.footH2 ? q.toe : front ? add(ankle, [side === 1 ? -7 : 7, 0]) : add(ankle, [11, 0]));
    return { front, hip, neck, head, sL, sR, hL, hR, arm1, arm2, leg1, leg2, toe1: toe(leg1[1], 1), toe2: toe(leg2[1], 2), dirT: toward };
  }

  // Shapes are kept as data ([tag, class, attrs]) so the picture is built once
  // and each frame only moves its points.
  const f = (n) => Math.round(n * 10) / 10;
  const ln = (a, b, cls) => ['line', cls, { x1: f(a[0]), y1: f(a[1]), x2: f(b[0]), y2: f(b[1]) }];
  const dot = (c, r, cls) => ['circle', cls, { cx: f(c[0]), cy: f(c[1]), r }];
  const limb = (root, seg, toe, cls) => [ln(root, seg[0], cls), ln(seg[0], seg[1], cls), ...(toe ? [ln(seg[1], toe, cls)] : [])];

  function props(list, j) {
    const hands = j.front ? [j.arm1[1], j.arm2[1]] : [j.arm1[1]];
    const out = [];
    for (const p of list) {
      const [type, ...v] = p;
      if (type === 'rect') out.push(['rect', 'dp', { x: v[0], y: v[1], width: v[2], height: v[3], rx: 2 }]);
      else if (type === 'line') out.push(['line', 'dp', { x1: v[0], y1: v[1], x2: v[2], y2: v[3] }]);
      else if (type === 'bar') { const h = j.arm1[1]; out.push(ln([h[0] - 3, h[1]], [h[0] + 3, h[1]], 'dw'), dot(h, 10, 'dplate')); }
      else if (type === 'db') hands.forEach((h) => { out.push(ln([h[0] - 6, h[1]], [h[0] + 6, h[1]], 'dw'), dot([h[0] - 6, h[1]], 3.5, 'dplate'), dot([h[0] + 6, h[1]], 3.5, 'dplate')); });
      else if (type === 'hbar') { const h = j.arm1[1]; out.push(ln([h[0], h[1] - 7], [h[0], h[1] + 7], 'dw')); }
      else if (type === 'wheel') { const h = j.arm1[1]; out.push(dot([h[0], 186 - 8], 8, 'dplate')); }
      else if (type === 'plateFoot') { const a = j.leg1[1], k = j.leg1[0]; const dx = a[0] - k[0], dy = a[1] - k[1], d = Math.hypot(dx, dy) || 1; out.push(ln([a[0] + 8 - (dy / d) * 14, a[1] + (dx / d) * 14], [a[0] + 8 + (dy / d) * 14, a[1] - (dx / d) * 14], 'dw')); }
      else if (type === 'cable') {
        const targets = v[2] === 'foot2' ? [j.leg2[1]] : v[2] === 'one' ? [j.arm1[1]] : hands;
        targets.forEach((h, i) => { const ax = i ? 2 * j.hip[0] - v[0] : v[0]; out.push(ln([ax, v[1]], h, 'dc'), dot([ax, v[1]], 3, 'dp')); });
      }
    }
    return out;
  }

  function shapes(def, s) {
    const j = solve(mix(def.a, def.b, s));
    const far = j.front ? 'df' : 'df far';
    return [
      ['line', 'dg', { x1: -20, y1: G + 1.5, x2: 230, y2: G + 1.5 }],
      ...limb(j.hR, j.leg2, j.toe2, far), ...limb(j.sR, j.arm2, null, far),
      ...props(def.props, j),
      ln(j.hip, j.neck, 'df'), ...(j.front ? [ln(j.sL, j.sR, 'df'), ln(j.hL, j.hR, 'df')] : []),
      dot(j.head, L.head, 'dh'),
      ...limb(j.hL, j.leg1, j.toe1, 'df'), ...limb(j.sL, j.arm1, null, 'df'),
      ...[j.arm1[0], j.leg1[0], j.hip].map((p) => dot(p, 2.6, 'dj')),
    ];
  }
  const markup = (list) => list.map(([tag, cls, at]) => `<${tag} class="${cls}" ${Object.entries(at).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  const draw = (def, s) => markup(shapes(def, s));

  // One rep, about 2 seconds: a smooth move each way with a short hold at both
  // ends, so it reads as reps rather than a sway. (Demos start at either end of
  // the lift, so both directions get the same speed.)
  const PERIOD = 2000;
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  function tempo(u) {
    if (u < 0.38) return easeInOut(u / 0.38);
    if (u < 0.5) return 1;
    if (u < 0.88) return 1 - easeInOut((u - 0.5) / 0.38);
    return 0;
  }
  const motionQuery = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  // Bring a [data-demo] element to life. It stops by itself once it leaves the page.
  function mount(el) {
    if (el.__demo) return;
    el.__demo = true;
    const def = M[kind(el.dataset.demo)];
    const svg = el.querySelector('svg');
    if (!svg) return;
    svg.innerHTML = draw(def, 0);
    const nodes = [...svg.children];
    const t0 = performance.now();
    const frame = (now) => {
      if (!el.isConnected) return;
      const u = ((now - t0) % PERIOD) / PERIOD;
      const s = motionQuery && motionQuery.matches ? (u < 0.5 ? 0 : 1) : tempo(u);
      shapes(def, s).forEach(([, , at], i) => { const n = nodes[i]; if (n) for (const k in at) n.setAttribute(k, at[k]); });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  window.StickDemo = { kind, cue: (name) => M[kind(name)].cue, mount, draw: (name, s) => draw(M[kind(name)], s), kinds: Object.keys(M) };
})();
