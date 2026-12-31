# Foot finder

`src/locate.js` runs a network with 53,000 weights that marks both toe tips in a 96 x 128 picture. It learned from drawings only. No photos of people were used for training. These are the steps that made it, for when it needs to learn something new, such as a type of shoe it misses.

```sh
pip install jax numpy
for part in 0 1 2 3; do node generate.js $part 10000 train_$part 1 & done; wait
node generate.js 9 1500 check 2
python train.py 8000 finder.pkl
python export.py finder.pkl ../../src/locate-weights.js
```

This takes about 20 minutes on four cores. Add looks in `generate.js` and `feet.js`, then continue from the last result with `python train.py 8000 better.pkl finder.pkl`. Afterwards run `npm test` and `npm run bench` in the project folder. Keep the generated files out of Git.

The shipped weights saw 76,000 drawings in two rounds. On drawings it had never seen, half of the toe tips were within 3 pixels of a 320-pixel-wide frame and 96% within 20. On 14 real top-down photos it marked both feet correctly in 8. The others had objects right at the toes, spare shoes in view, or very large feet.
