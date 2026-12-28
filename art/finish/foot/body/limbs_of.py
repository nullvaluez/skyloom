"""m between the joints of the pilot: folds.py sews by them, skin.py hangs by them, and lib/fly/finish/foot/kit/arms.js (LENGTH) has the same"""
import numpy as np
UPPER, FORE, THIGH, SHIN = .295, .262, .425, .400
BENT, LONG = 62, 28      # degrees of the elbow in the two shapes a sleeve is sewn in (SEWN in arms.js)
ROLL = 30      # degrees the hand is turned about the arm in the bent one: as he holds the toggles


def roll_share(s):
    """how much of the turn of his hand a place on the arm goes along with; s: m from the elbow, below 0 toward the hand (skin.py sleeves)"""
    return np.clip((-np.asarray(s, float) - .055) / .170, 0, 1)


KNEE = -38
ZIP = .27, -.178, -.036      # of the pocket on the forearm: where round the sleeve (0..1), from and to, m from the elbow
STRAP = -.222      # m from the elbow: where a strap draws the sleeve together, on the left arm that of the altimeter
