# Expression errors and BIND in Comunica

`prototype.patch` changes the compiled files of Comunica's `next/minor` (7a8e805). With `EXP_BIND=1`, `BIND` evaluates
without promises. With `EXP_ERR=1`, all expression errors are one shared object without stack trace and message, which
estimates what returning errors as values can save.

```sh
# In a checkout of comunica/comunica at 7a8e805, after yarn install
patch -p1 < prototype.patch
COMUNICA=<checkout> EXP_BIND=1 EXP_ERR=1 node bench.js 4
```

The measurements are in `results_2027-01-02.log`.
