# Outside engines

These are other people's chess engines, included as they were published. Each
folder has the engine's files, unmodified, and its licence. The only files here
written for this app are the two called `adapter.js`: they load an engine that
doesn't speak UCI and pass it a position.

The version is part of the folder name, or the file never changes, because the
service worker keeps these files for good once they are downloaded. To update
an engine, add a new folder rather than replacing the files in the old one.

| Folder | From |
| --- | --- |
| `stockfish-19` | npm `stockfish@19.0.2`, `bin/stockfish-19-lite-single.*` (https://github.com/nmrugg/stockfish.js) |
| `lozza-9.0` | https://github.com/op12no2/lozza, tag `v9.0`, `lozza.js` |
| `tomitank-7.0` | https://github.com/tomitank/tomitankchess, commit `543dffa`, `tomitankChess.js` |
| `garbochess` | https://github.com/glinscott/garbochess-js, commit `4ff0f9e`, `js/garbochess.js` |
| `p4wn` | https://github.com/douglasbagnall/p4wn, commit `fcdda9f`, `src/engine.js` |
| `js-chess-engine` | licence only; the code is the npm package `js-chess-engine@2.4.6` |
| `maia-3` | licences only; the code and model are the npm packages `maia3-js@0.2.0` and `onnxruntime-web@1.31.1`. The model comes from https://github.com/CSSLab/maia3 |
