/**
 * Landmark index groups for MediaPipe Face Mesh (478 points incl. iris).
 * Sources: MediaPipe face_mesh connections; iris indices 468–477.
 */
export const LEFT_EYE = {
  // subject's left eye (appears on the right of an unmirrored image)
  outer: 263,
  inner: 362,
  top: [386, 385, 387] as const,
  bottom: [374, 380, 373] as const,
  iris: [473, 474, 475, 476, 477] as const, // 473 = centre
  ring: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466] as const,
};

export const RIGHT_EYE = {
  outer: 33,
  inner: 133,
  top: [159, 158, 160] as const,
  bottom: [145, 153, 144] as const,
  iris: [468, 469, 470, 471, 472] as const, // 468 = centre
  ring: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246] as const,
};

export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
] as const;

export const LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185] as const;

export const NOSE_TIP = 1;
export const FOREHEAD = 10;
export const CHIN = 152;
