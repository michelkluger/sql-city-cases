# SQL City Cases

Learn SQL by solving ten mysteries across Zürich. Each case is a small SQLite database, a cast of suspects and a series of steps. A step shows an example, then asks for a similar query, then a harder one. Every answer adds facts to your case notes, until you can make the arrest.

Everything runs in the browser through [sql.js](https://github.com/sql-js/sql.js). There is no server.

**Play it:** https://michelkluger.github.io/sql-city-cases/

## Run it

Serve the folder with any static server, for example:

```sh
npx serve .
```

Then open the printed address. Opening `index.html` straight from disk will not work, because the cases are fetched as JSON files.

## Layout

- `index.html`: the game engine and the styles.
- `coach.js`: explains common SQL mistakes in plain words, draws the clause-order strip, and marks what to change in an example. Tested by `tests/coach.test.mjs`.
- `cases/NN-id.json`: one case each. It holds the seed SQL, the line-up, the stops, and steps with their answers and story effects.
- `tests/check-answers.mjs`: runs every answer against its case database. It checks that nothing errors, no answer comes back empty, and the last step names the culprit.

```sh
npm install
npm test
```

## Writing a case

Each step has a `kind`:
- `example`: the player runs the query in `q`.
- `try` and `harder`: the player writes a query, and the result must match the one from `a`. Rows are compared in any order, unless `ordered` is set.

`fx` lists what a solved step adds to the notes: evidence (`e`), a timeline entry (`t`), or a tag or status on a person (`p`).

## License

MIT. See [LICENSE](LICENSE).
