# How we would like patches made

## Size and scope of a fix
- Fix the cause in the shared function when several endpoints use it, not only the reported endpoint. No other refactoring.

## Code style
- CommonJS, 4-space indentation, like the surrounding code. Few comments, only where the code is not obvious.
- No new dependencies.

## Tests
- Add a regression test to the nearest existing file in `src/test`, or a new one there named like its neighbours.

## Branch and commit message
- Against the `1.7` branch. Describe the change in behavior in plain words.
