import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from preview import *
worn = [w for w in sys.argv[1].split('+') if w and w != 'base']
idxs = [int(x) for x in sys.argv[2].split(',')]
s = int(sys.argv[4]) if len(sys.argv) > 4 else 5
strip_img(idxs, worn, scale=s).save(sys.argv[3])
