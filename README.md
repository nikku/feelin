# feelin

[![CI](https://github.com/nikku/feelin/actions/workflows/CI.yml/badge.svg)](https://github.com/nikku/feelin/actions/workflows/CI.yml)

A [DMN](https://www.omg.org/spec/DMN/) FEEL parser and interpreter written in JavaScript. [__:arrow_right: Try it out__](https://nikku.github.io/feel-playground).


## Usage

```javascript
import {
  unaryTest,
  evaluate
} from 'feelin';

unaryTest('1', { '?': 1 }); // { value: true, warnings: [] }
unaryTest('[1..end]', { '?': 1, end: 10 }); // { value: true, warnings: [] }

evaluate("Mike's daughter.name", {
  'Mike\'s daughter.name': 'Lisa'
}); // { value: 'Lisa', warnings: [] }

evaluate('for a in [1, 2, 3] return a * 2'); // { value: [ 2, 4, 6 ], ... }

evaluate('every rate in rates() satisfies rate < 10', {
  rates() {
    return [ 10, 20 ];
  }
}); // { value: false, warnings: [] }
```

To understand `null` conversions due to errors, inspect `warnings` returned:

```javascript
const { value, warnings } = evaluate('x');

console.log(warnings);
// [
//   {
//     message: "Variable 'x' not found",
//     type: 'NO_VARIABLE_FOUND',
//     position: { from: 0, to: 1 },
//   }
// ]
```

### Compile expressions

To evaluate the same expression repeatedly, compile it once:

```javascript
import { compileExpression, compileUnaryTests } from 'feelin';

const greeting = compileExpression('"Hello " + name');

greeting.evaluate({ name: 'Lisa' }); // { value: 'Hello Lisa', warnings: [] }
greeting.evaluate({ name: 'Bart' }); // { value: 'Hello Bart', warnings: [] }

const inRange = compileUnaryTests('[1..end]');

inRange.unaryTest({ '?': 5, end: 10 }); // { value: true, warnings: [] }
```

Names that contain operators, special characters or keywords must be known when compiling. Provide them via a context with the same structure; plain values do not matter:

```javascript
const orderId = compileExpression('order-id', { 'order-id': null });

orderId.evaluate({ 'order-id': 9 }); // { value: 9, warnings: [] }
```

## Features

* [x] Recognizes full FEEL grammar
* [x] Context sensitive (incl. names with spaces)
* [x] Recovers on errors
* [x] Temporal types and operations
* [x] Built-in FEEL functions
* [ ] Full [DMN TCK](https://github.com/dmn-tck/tck) compliance (cf. [coverage](./docs/DMN_TCK.md))


## Build and Run

```sh
# build the library and run all tests
npm run all

# spin up for local development
npm run dev

# execute FEEL tests in DMN TCK
npm run tck
```


## Related

* [lezer-feel](https://github.com/nikku/lezer-feel) - FEEL language definition for the [Lezer](https://lezer.codemirror.net/) parser system
* [feel-playground](https://github.com/nikku/feel-playground) - Interactive playground to learn the FEEL language


## Security Considerations

[feelin](https://github.com/nikku/feelin) is not a sandbox: It evaluates FEEL expressions without limiting execution time or memory. Thus, it is not safe to use on untrusted input.

Pass a `check` to keep track of an ongoing evaluation. It is called repeatedly, and may throw to stop the evaluation, for example after a timeout:

```javascript
const end = performance.now() + 5000;

evaluate(expression, context, undefined, {
  check() {
    if (performance.now() > end) {
      throw new Error('timeout');
    }
  }
});
```

A `check` does not abort blocking operations in flight, such as a regular expression that backtracks excessively (ReDoS).


## License

MIT
