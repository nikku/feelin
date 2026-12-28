import { inspect } from 'node:util';

import { expect } from './helpers.js';

import {
  unaryTest,
  evaluate,
  date,
  duration,
  FeelRange,
  FeelFunction,
  isRange,
  isFunction
} from 'feelin';


describe('interpreter', function() {

  describe('public API', function() {

    it('should expose wrapper classes', function() {
      expect(FeelRange).to.be.a('function');
      expect(FeelFunction).to.be.a('function');
    });


    it('should return wrapper values from evaluate', function() {
      expect(evaluate('[1..10]').value).to.be.an.instanceof(FeelRange);
      expect(evaluate('function(x) x + 1').value).to.be.an.instanceof(FeelFunction);
    });


    it('should expose <isRange> guard', function() {
      expect(isRange).to.be.a('function');

      expect(isRange(evaluate('[1..10]').value)).to.be.true;
      expect(isRange(evaluate('function(x) x + 1').value)).to.be.false;
      expect(isRange(5)).to.be.false;
      expect(isRange(null)).to.be.false;
    });


    it('should expose <isFunction> guard', function() {
      expect(isFunction).to.be.a('function');

      expect(isFunction(evaluate('function(x) x + 1').value)).to.be.true;
      expect(isFunction(evaluate('[1..10]').value)).to.be.false;
      expect(isFunction(5)).to.be.false;
      expect(isFunction(null)).to.be.false;
    });

  });


  describe('evaluate', function() {

    describe('built-ins', function() {

      expr('starts    with("a", "a")', true);

      expr('starts with   ("a", "a")', true);

    });


    describe('ArithmeticExpression', function() {

      expr('1 + 1', 2);

      expr('2 * (3 + 5)', 16);

      expr('a * (b)', 15, {
        a: 3,
        b: 5
      });

      expr('-(a)', -3, {
        a: 3
      });

      expr('-10--5', -5);

      expr('10**5', 100000);

      expr('10^5', 100000);

      expr('[2] ** 4', null);

      expr('0.0 / 0.0', null);

      expr('null - 3', null);

      expr('null / 10', null);

      expr('10 ** null', null);

      expr('null ** null', null);

      expr('"FOO" / 10', null);

      expr('10 * {}', null);

      expr('[ 5 ] * 2', null);

      expr('duration("P1D") * "2"', null);

      expr('"2" * duration("P1D")', null);

      expr('date("2020-01-01") * 2', null);

      expr('2 * date("2020-01-01")', null);

      expr('2 - [ 0 ]', null);


      describe('string addition', function() {

        expr('"a" + "b"', 'ab');

        expr('"a" + null', null);

        expr('null + "a"', null);

        expr('"a" + string(1)', 'a1');

        expr('1 + "a"', null);

      });


      describe('temporal arithmetic', function() {

        expr('-@"P1D"', duration('-P1D'));
        expr('-@"P1Y2M"', duration('-P1Y2M'));
        expr('-@"-PT2H"', duration('PT2H'));
        expr('-@"P0M"', duration('P0M'));
        expr('+@"P1D"', null);
        expr('+@"P1Y2M"', null);
        expr('-@"P1DT2H"', duration('-P1DT2H'));
        expr('-@"P99999999Y"', duration('-P99999999Y'));

        expr('time("23:59:00") + duration("PT2M") = time("00:01")', true);
        expr('time("00:01") - duration("PT2M") = time("23:59:00")', true);

        expr('time("23:59:00") + duration("PT2M") + duration("P1D") = time("00:01")', true);
        expr('time("23:59:00") + duration("PT2M") + duration("P1M") = time("00:01")', true);

        // time subtraction yields a signed days-and-time duration (mirroring
        // camunda/feel-scala); zoned times subtract as instants
        expr('string(time("10:30:00") - time("09:00:00"))', 'PT1H30M');
        expr('string(time("09:00:00") - time("10:00:00"))', '-PT1H');
        expr('string(time("12:00:00+01:00") - time("10:00:00+01:00"))', 'PT2H');
        expr('time("00:01:00@Etc/UTC") - time("23:59:00z") = duration("-PT23H58M")', true);

        expr(`
          time("23:59:00z") + duration("PT2M") =
          time("00:01:00z")
        `, true);

        expr('date("2012-12-24") + date("2012-12-24")', null);
        expr('date("2012-12-25") - date("2012-12-24") = duration("P1D")', true);

        expr(`
          date and time("2012-12-24T23:59:00") +
          date and time("2012-12-25T00:00:00")
        `, null);

        expr(`
          date and time("2012-12-24T23:59:00") + duration("PT1M") =
          date and time("2012-12-25T00:00:00")
        `, true);

        expr(`
          date and time("2012-12-25T00:00:00") - duration("PT1M") =
          date and time("2012-12-24T23:59:00")
        `, true);

        expr(`
          date and time("2012-12-25T00:00:00z") - duration("PT1M") =
          date and time("2012-12-24T23:59:00z")
        `, true);

        expr('duration("P1D") + duration("P1D")', duration('P2D'));
        expr('duration("PT1M") + duration("PT1M")', duration('PT2M'));

        // days / time durations add as 24h day units, without balancing
        // into calendar months (P20D + P20D = P40D, not P1M9D)
        expr('duration("P20D") + duration("P20D")', duration('P40D'));
        expr('duration("P25D") + duration("P10D")', duration('P35D'));

        // years / months durations add independently of any calendar
        expr('duration("P1Y") + duration("P2M") = duration("P1Y2M")', true);
        expr('duration("P1Y2M") - duration("P6M") = duration("P8M")', true);
        expr('duration("P18M") + duration("P0M") = duration("P1Y6M")', true);
        expr('string(duration("P1Y") + duration("P2M"))', 'P1Y2M');

        expr('2 * duration("P1Y8M")', duration('P3Y4M'));
        expr('duration("P1Y") * 0.5', duration('P6M'));
        expr('duration("P50M") * 0.14', duration('P7M'));
        expr('duration("P3M") * -2', duration('-P6M'));
        expr('duration("P1M") * 0', duration('P0M'));
        expr('duration("P1M") * 0.5', null);
        expr('duration("P50M") * 0.14000000000000004', null);
        expr('duration("P1M") * 5000000000', null);
        expr('duration("P1M") * 999999999999999999', null);
        expr('duration("P1D") * 2', duration('P2D'));
        expr('2 * duration("PT2H")', duration('PT4H'));
        expr('duration("P1DT2H") * -0.5', duration('-PT13H'));
        expr('duration("-PT2H") * -2', duration('PT4H'));
        expr('duration("P1D") * 0', duration('PT0S'));
        expr('duration("PT0.00000001S") * 0.1', duration('PT0.000000001S'));
        expr('duration("-PT0.000000001S") * 2', duration('-PT0.000000002S'));
        expr('duration("P200D") * 0.1', duration('P20D'));
        expr('duration("P200DT0.000000001S") * 1', duration('P200DT0.000000001S'));
        expr('duration("PT1S") * (10**-9)', duration('PT0.000000001S'));
        expr('duration("PT0.000000001S") * 0.5', null);
        expr('duration("P1D") * 5000000000', null);
        expr('duration("P1D") * 999999999999999999', null);
        expr('duration("PT1S") * (10**999)', null);

        // years / months and days / time durations are distinct FEEL types;
        // combining the two kinds is undefined and yields null (mirrors
        // camunda/feel-scala, which has no mixed-kind arithmetic case)
        expr('duration("P1Y") + duration("P1D")', null);
        expr('duration("P1D") + duration("P1Y")', null);
        expr('duration("P1Y") - duration("P1D")', null);
        expr('duration("P0Y") + duration("P0D")', null);

        expr('date("2023-10-06") + duration("PT1H")', date('2023-10-06T01:00Z'));
        expr('date("2023-10-06") + duration("P1D")', date('2023-10-07'));
        expr('date("2023-10-06") + duration("P7D")', date('2023-10-13'));
        expr('date("2023-10-06") + duration("P1M")', date('2023-11-06'));
        expr('date("2023-10-06") + duration("P1Y")', date('2024-10-06'));
        expr('date("2023-10-06") - duration("PT1H")', date('2023-10-05T23:00Z'));
        expr('date("2023-10-06") - duration("P1D")', date('2023-10-05'));
        expr('date("2023-10-06") - duration("P7D")', date('2023-09-29'));
        expr('date("2023-10-06") - duration("P1M")', date('2023-09-06'));
        expr('date("2023-10-06") - duration("P1Y")', date('2022-10-06'));
        expr('date("2023-10-06") + duration("P1M") = date("2023-11-06")', true);
        expr('date("2023-10-06") - duration("P1M") = date("2023-09-06")', true);

      });

    });


    describe('FunctionInvocation', function() {

      expr('with spaces()', 1, {
        'with spaces': function() {
          return 1;
        }
      });

      expr('with  spaces()', 1, {
        'with spaces': function() {
          return 1;
        }
      });

      expr('foo.bar(b, c)', 5, {
        foo: {
          bar: function(b, c) {
            return b + c;
          }
        },
        b: 2,
        c: 3
      });

      expr('foo()', 5, {
        foo: function() {
          return 5;
        }
      });

      expr('foo(a: true)', null, {
        foo: function() {
          return true;
        }
      });

      expr('foo(a: true, c: "NOT_NEEDED")', null, {
        foo: function(a, b) {
          return [ a, b ];
        }
      });

      expr('foo(b: true)', [ undefined, true ], {
        foo: function(a, b) {
          return [ a, b ];
        }
      });

      expr('foo(b: 1, a: "FOO" )', [ 'FOO', 1 ], {
        foo: function(a, b) {
          return [ a, b ];
        }
      });

      expr('foo(b: 1, a: "FOO" )', [ 'FOO', 1 ], {
        foo(a, b) {
          return [ a, b ];
        }
      });

      expr('foo(b: 1, a: "FOO" )', [ 'FOO', 1 ], {
        foo: (a, b) => {
          return [ a, b ];
        }
      });

      expr('foo(a + b)', 10, {
        foo: (n) => n,
        a: 3,
        b: 7
      });

      // call with wrong args
      expr('foo(5)', null, {
        foo: function() {
          return 5;
        }
      });

      // var args function
      expr('foo(1, 2, 3)', [ [ 1, 2, 3 ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

      expr('foo(1)', [ 1, [] ], {
        foo: function(firstArg, ...varArgs) {
          return [ firstArg, varArgs ];
        }
      });

      expr('foo(firstArg: 1)', [ 1, [] ], {
        foo: function(firstArg, ...varArgs) {
          return [ firstArg, varArgs ];
        }
      });

      expr('foo(firstArg: 1, varArgs: null)', [ 1, [] ], {
        foo: function(firstArg, ...varArgs) {
          return [ firstArg, varArgs ];
        }
      });


      expr('foo(varArgs: [ 1, 2, 3 ])', [ [ 1, 2, 3 ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

      expr('foo(varArgs: 1)', [ [ 1 ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

      expr('foo(varArgs: 0)', [ [ 0 ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

      expr('foo(varArgs: false)', [ [ false ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

      expr('foo(varArgs: "")', [ [ '' ] ], {
        foo: function(...varArgs) {
          return [ varArgs ];
        }
      });

    });


    describe('FunctionDefinition', function() {

      expr(`
        ({
          foo: function(a + b) a +b + 5,
          bar: foo(5)
        }).bar
      `, 10);

      expr(`
        ({
          woop: 5,
          foo: function(a + b) a +b + woop,
          bar: foo(5)
        }).bar
      `, 10);

      expr(`
        (function(x,y) x < y)(1, 3)
      `, true);

      // external functions are not supported
      expr(`
        {
          a: function() external { anything: "goes" }
        }
      `, { a: null });

    });


    describe('ForExpression', function() {

      expr('for i in [] return i', []);

      expr('for a in b return (a).c', [ 1, 2 ], {
        b: [
          { c: 1 },
          { c: 2 }
        ]
      });

      expr('for w in widths, h in heights return w * h', [ 20, 40, 40, 80 ], {
        widths: [
          2,
          4
        ],
        heights: [
          10,
          20
        ]
      });

      expr('for i in 2..count(l) return l[i] + l[i-1]', [ 5, 8, 13, 21 ], {
        l: [ 2, 3, 5, 8, 13 ]
      });

      expr('for a in 1 .. -1 return a', [ 1, 0, -1 ]);

      expr('for a in 1 .. 3 return a', [ 1, 2, 3 ]);

      expr('for a in 1 .. 0 return a', [ 1, 0 ]);

      expr('for a in 1 .. 3.5 return a', [ 1, 2, 3 ]);

      expr('for a in [ 1 .. 3.5 ] return a', [ 1, 2, 3 ]);

      expr('for a in 3.5 .. 1 return a', [ 3.5, 2.5, 1.5 ]);

      expr('for a in 2.5 .. 0.5 return a', [ 2.5, 1.5, 0.5 ]);

      expr('for a in 0.5 .. 2.5 return a', [ 0.5, 1.5, 2.5 ]);

      expr('for a in 0.1 .. 4.1 return a', [ 0.1, 1.1, 2.1, 3.1, 4.1 ]);

      expr('for a in [1.2 .. 2.2) return a', [ 1.2 ]);

      expr('for a in b .. b return a', [ Number.MAX_SAFE_INTEGER ], { b: Number.MAX_SAFE_INTEGER });

      expr('for a in (1 .. 1] return a', []);

      expr('for a in (1 .. 2] return a', [ 2 ]);

      expr('for a in [1 .. 3) return a', [ 1, 2 ]);

      expr('for a in (3 .. 1) return a', [ 2 ]);

      expr('for a in 1 .. 2, b in 1 .. 2 return a * 10 + b', [ 11, 12, 21, 22 ]);

      expr('for i in 0..4 return if i = 0 then 1 else i * partial[-1]', [ 1, 1, 2, 6, 24 ]);

      expr('for i in 1..3 return partial', [ [], [ [] ], [ [], [ [] ] ] ]);

      expr('for i in 1..2 return { p: partial }', [ { p: [] }, { p: [ { p: [] } ] } ]);

      expr('{ fns: for i in 1..3 return function() count(partial), c: fns[1]() }.c', 0);

      expr('for i in 1..2 return { a: for j in 1..2 return count(partial), b: count(partial) }', [
        { a: [ 0, 1 ], b: 0 },
        { a: [ 0, 1 ], b: 1 }
      ]);

      expr('for i in [1, 2] return i * b', [ 10, 20 ], {
        'b': 10
      });

      expr('for i in numbers return i * 10', [ 10, 20 ], {
        'numbers': [ 1, 2 ]
      });

      expr('for condition in [ > 5, [1..3], 5 ] return 6 in condition', [ true, false, false ]);

      expr('for i in days in weekend return if i = "sunday" then true else false', [ false, true ], { 'days in weekend': [ 'saturday', 'sunday' ] });

      expr('for i in null return i', null);

      expr('for i in null, y in [ 1 ] return [ i, y ]', null);

      expr('for y in [ 1 ], i in null return [ i, y ]', null);

      expr('for a in 1 return a', null);

      expr('for x in [ [1,2], [3,4] ], y in x return y', [ 1, 2, 3, 4 ]);
      expr('for x in [ [ a, b ], c ], y in x, z in y return z', [ 1, 2, 3, 4, 5, 6, 7, 8 ], {
        a: [ 1, 2 ],
        b: [ 3, 4 ],
        c: [ [ 5, 6 ], [ 7,8 ] ]
      });
      expr('for x in [ [ i + 1, i + 2 ], [ i + 3, i + 4] ], y in x return y', [ 1, 2, 3, 4 ], {
        i: 0
      });

      expr('for x in [ 1 ], y in [x + 1] return y', [ 2 ]);

      expr('for x in [ 1, null ], y in [ x + 1 ] return y', [ 2, null ]);

      exprSkip('for i in [2..1] return i', null);

    });


    describe('QuantifiedExpression', function() {

      expr('every e in [0, 1] satisfies e != 2', true);

      expr('every b in a satisfies b < 10', true, {
        a: [
          9,
          5
        ]
      });

      expr('every b in a satisfies b < 10', false, {
        a: [
          12,
          5
        ]
      });

      expr('every b in a satisfies b < 10', true, {
        a: [ ]
      });

      expr('every w in widths, h in heights satisfies w * h < 100', true, {
        widths: [
          2,
          4
        ],
        heights: [
          10,
          20
        ]
      });

      expr('every x in [ [1, 2], [3, 4] ], y in x satisfies y < 5', true);
      expr('every x in [ [1, 2], [3, 4] ], y in x satisfies y > 3', false);

      expr('every e in [0] satisfies e = 0', true);

      expr('every e in [2] satisfies e = b * 2', true, {
        b: 1
      });

      expr('every e in 0 .. 1 satisfies e != 2', true);

      expr('some b in a satisfies b < 10', true, {
        a: [
          12,
          5
        ]
      });

      expr('some w in widths, h in heights satisfies w * h < 30', true, {
        widths: [
          2,
          4
        ],
        heights: [
          10,
          20
        ]
      });

      expr('some x in [ [1, 2], [3, 4] ], y in x satisfies y > 5', false);
      expr('some x in [ [1, 2], [3, 4] ], y in x satisfies y > 3', true);

      expr('some e in 0 .. 1 satisfies e = 1', true);

      expr('every e in null satisfies e != 2', null);

      expr('some e in 1 satisfies e != 2', null);

      expr('some x in [true] satisfies true', true);
      expr('some x in true satisfies true', null);

      expr('some x in [false] satisfies true', true);
      expr('some x in false satisfies true', null);

      expr('some x in [false] satisfies false', false);
      expr('some x in false satisfies false', null);

    });


    describe('Comparison', function() {

      expr('5 > 10', false);

      expr('5 >= 5', true);

      expr('"A" < "Z"', true);
      expr('"A" <= "Z"', true);
      expr('"A" > "Z"', false);
      expr('"A" >= "Z"', false);

      expr('"A" < "A"', false);
      expr('"A" <= "A"', true);
      expr('"A" > "A"', false);
      expr('"A" >= "A"', true);

      expr('"AA" < "ZZ"', true);
      expr('"AA" <= "ZZ"', true);
      expr('"AA" > "ZZ"', false);
      expr('"AA" >= "ZZ"', false);

      expr('"AA" < "AA"', false);
      expr('"AA" <= "AA"', true);
      expr('"AA" > "AA"', false);
      expr('"AA" >= "AA"', true);

      expr('"1016AB" >= "1015CJ" and "1016AB" <= "1020ZZ"', true);
      expr('"1015CJ" >= "1015CJ" and "1015CJ" <= "1020ZZ"', true);
      expr('"1020ZZ" >= "1015CJ" and "1020ZZ" <= "1020ZZ"', true);
      expr('"1014AA" >= "1015CJ" and "1014AA" <= "1020ZZ"', false);
      expr('"1021AA" >= "1015CJ" and "1021AA" <= "1020ZZ"', false);

      expr('1 between -1 and 5', true);

      expr('1 between 5 and -1', true);

      expr('"b" between "b" and "d"', true);
      expr('"a" between "b" and "d"', false);

      expr('"d" between "b" and "d"', true);
      expr('"e" between "b" and "d"', false);

      expr('1 between null and 3', null);
      expr('1 between 1 and null', null);

      exprSkip('1 between "b" and "d"', null);

      expr('"d" in ["b".."d"]', true);
      expr('"d" in ["b".."d")', false);
      expr('"b" in ["b".."d"]', true);
      expr('"b" in ("b".."d"]', false);

      expr('"1016AB" in ["1015CJ".."1020ZZ"]', true);
      expr('"1015CJ" in ["1015CJ".."1020ZZ"]', true);
      expr('"1020ZZ" in ["1015CJ".."1020ZZ"]', true);
      expr('"1015CJ" in ("1015CJ".."1020ZZ"]', false);
      expr('"1020ZZ" in ["1015CJ".."1020ZZ")', false);
      expr('"1014AA" in ["1015CJ".."1020ZZ"]', false);
      expr('"1021AA" in ["1015CJ".."1020ZZ"]', false);
      expr('"CC" in ["AA".."ZZ"]', true);
      expr('"AA" in ["AA".."ZZ"]', true);
      expr('"ZZ" in ["AA".."ZZ"]', true);
      expr('"AAA" in ["AA".."ZZ"]', true);
      expr('"ZZZ" in ["AA".."ZZ"]', false);

      expr('"d" in null', null);

      expr('5 in > 3', true);

      expr('5 in < 0', false);

      expr('"FOO" in "FOO1"', false);

      expr('"FOO" in "FOO"', true);

      expr('true in (false, false)', false);

      expr('true in (true, false)', true);

      // incomparable scalar list members are simply not equal
      // (per DMN TCK 0072-feel-in-test, boolean_001_a)
      expr('true in [false, 2, 3]', false);

      expr('5 in 6', false);

      expr('5 in 5', true);

      expr('5 in (> 0, <10)', true);

      expr('5 in ([0..10], [5..15])', true);

      expr('0 in (1, 0)', true);

      expr('0 in (1, 2)', false);

      expr('0 in (>1, <2)', true);

      expr('{a: "foo"} in [{b: "bar"}, {a: "foo"}]', true);

      expr('{a: "foo"} in {a: "foo"}', true);

      expr('date("2023-08-10") in > date("2023-08-09")', true);
      expr('date("2023-08-10") in >= date("2023-08-10")', true);
      expr('date("2023-08-10") in < date("2023-08-11")', true);
      expr('date("2023-08-10") in <= date("2023-08-10")', true);

      expr('duration("P10D") in < duration("P10D")', false);
      expr('duration("P10D") in <= duration("P10D")', true);
      expr('duration("P10D") in > duration("P10D")', false);
      expr('duration("P10D") in >= duration("P10D")', true);

      expr('duration("P3Y") in [duration("P2Y")..duration("P4Y")]', true);
      expr('duration("P2Y") in [duration("P2Y")..duration("P4Y")]', true);
      expr('duration("P4Y") in [duration("P2Y")..duration("P4Y")]', true);

      expr('duration("P4Y1M") in [duration("P2Y")..duration("P4Y")]', false);

    });


    // https://github.com/nikku/feelin/issues/49
    describe('Comparison > incompatible temporal types', function() {

      // `date`, `time` and `date and time` are distinct FEEL types; a value
      // of one type is never comparable to a value of another, so any such
      // comparison is `null` (equality/relational) rather than true/false

      // date <-> date and time
      expr('date("2024-01-01") = date and time("2024-01-01T00:00:00")', null);
      expr('date("2024-01-01") != date and time("2024-01-01T00:00:00")', null);
      expr('date("2024-01-01") < date and time("2024-01-02T00:00:00")', null);
      expr('date("2024-01-01") <= date and time("2024-01-01T00:00:00")', null);
      expr('date("2024-01-01") > date and time("2024-01-01T00:00:00")', null);
      expr('date("2024-01-01") >= date and time("2024-01-01T00:00:00")', null);
      expr('date and time("2024-01-01T10:00:00") > date("2024-01-01")', null);

      // date <-> time
      expr('time("10:00:00") = date("2024-01-01")', null);
      expr('time("10:00:00") > date("2024-01-01")', null);

      // date and time <-> time
      expr('date and time("2024-01-01T10:00:00") = time("10:00:00")', null);
      expr('date and time("2024-01-01T10:00:00") < time("11:00:00")', null);

      // between / in over incompatible temporal types
      expr('date("2024-01-01") between date and time("2024-01-01T00:00:00") and date and time("2024-01-05T00:00:00")', null);
      expr('date("2024-01-03") in [date and time("2024-01-01T00:00:00")..date and time("2024-01-05T00:00:00")]', null);

      // a comparable member still matches within an <in> list
      expr('date("2024-01-01") in (date and time("2024-01-01T00:00:00"), date("2024-01-01"))', true);

      // comparisons within the same temporal type keep working
      expr('date("2024-01-01") < date("2024-01-02")', true);
      expr('date("2024-01-01") = date("2024-01-01")', true);
      expr('date and time("2024-01-01T10:00:00") > date and time("2024-01-01T09:00:00")', true);
      expr('time("10:00:00") < time("11:00:00")', true);

    });


    describe('ForExpression > SimplePositiveUnaryTest', function() {

      expr(`
        for
          test in [ < 10, > 100 ]
        return
          test(40)
      `, [ false, false ]);

    });


    describe('Conjunction', function() {

      expr('true and true', true);

      expr('false and true', false);

      expr('null and true', null);

      expr('false and 1', false);

      expr('[] and 1', null);

      expr('null and 1', null);

      expr('true and 1', null);

    });


    describe('Disjunction', function() {

      expr('false or true', true);

      expr('null or true', true);

      expr('false or 1', null);

      expr('null or 1', null);

      expr('false or false', false);

    });


    describe('IfExpression', function() {

      expr('if 1 = 2 then 4 * 4 else 5 * 5', 25);

      expr('if 2 = 2 then 4 * 4 else 5 * 5', 16);

      expr('if 5 > 10 then 15 else false', false);

      expr('if 15 > 10 then 15 else false', 15);

      expr('if a > 10 then 15 else 5', 15, {
        a: 12
      });

      expr('if a > 10 then 15 else 5', 5, {
        a: 8
      });

      expr('if a then 15 else 5', 5, {
        a: null
      });

    });


    describe('InstanceOfExpression', function() {

      function B() { }

      expr('a instance of B', true, {
        a: new B(),
        B
      });

      expr('a instance of B', false, {
        a: 5,
        B
      });

      // primitives
      expr('1 instance of number', true);
      expr('"foo" instance of number', false);
      expr('"foo" instance of string', true);
      expr('true instance of boolean', true);
      expr('1 instance of boolean', false);

      // Any / Null (null safety, see #7)
      expr('1 instance of Any', true);
      expr('"x" instance of Any', true);
      expr('null instance of Any', false);
      expr('null instance of Null', true);
      expr('null instance of boolean', false);
      expr('null instance of number', false);

      // temporal
      expr('date("2018-12-08") instance of date', true);
      expr('date("2018-12-08") instance of time', false);
      expr('@"P10Y" instance of years and months duration', true);
      expr('@"P10D" instance of days and time duration', true);
      expr('@"P10Y" instance of days and time duration', false);
      expr('@"P10D" instance of years and months duration', false);
      expr('@"10:30:11@Australia/Melbourne" instance of time', true);
      expr('@"2018-12-08T10:30:11+11:00" instance of date and time', true);

      // range
      expr('[1..10] instance of range', true);
      expr('5 instance of range', false);

      // list
      expr('[1, 2] instance of list', true);
      expr('[1, 2] instance of list<number>', true);
      expr('[1, "a"] instance of list<number>', false);
      expr('[] instance of list<number>', true);
      expr('[[1], [2, 3]] instance of list<list<number>>', true);

      // context
      expr('{a: 1} instance of context', true);
      expr('{a: 1} instance of context<a: number>', true);
      expr('{a: "x"} instance of context<a: number>', false);
      expr('{a: 1} instance of context<a: number, b: string>', false);

      // nested null conforms to any type
      expr('[1, null] instance of list<number>', true);
      expr('[null] instance of list<string>', true);
      expr('[[null]] instance of list<list<number>>', true);
      expr('[null, "a"] instance of list<number>', false);
      expr('{a: null} instance of context<a: string>', true);
      expr('{a: {b: null}} instance of context<a: context<b: number>>', true);
      expr('{a: [null]} instance of context<a: list<number>>', true);
      expr('{} instance of context<a: string>', false);
      expr('[null] instance of list<Any>', true);

      // function
      expr('(function(x) x) instance of function<number>->number', true);
      expr('5 instance of function<number>->number', false);

    });


    describe('PathExpression', function() {

      expr('a.b', 1, {
        a: {
          b: 1
        }
      });

      expr('(a).b', 1, {
        a: {
          b: 1
        }
      });

      expr('(a).b', [ 1, 2 ], {
        a: [
          {
            b: 1
          },
          {
            b: 2
          }
        ]
      });

      expr('(a).b.c', 1, {
        a: {
          b: {
            c: 1
          }
        }
      });

      expr('[ { x: 1, y: 2}, { x: 2, y: 3} ].y', [ 2, 3 ]);
      expr('[ { x: 1, y: null }, { x: 2 }, { y: 1 } ].y', [ null, null, 1 ]);
      expr('[ {x: 1, y: 2} ].y', [ 2 ]);
      expr('[ { x: 1 } ].y', [ null ]);

      expr('null.y', null);

      expr('{ a: 1 }.b', null);

      expr('{ a: 1 }.a.b', null);

      expr('number(a.string)', 10, { a: { string: '10' } });
      expr('number(a.string)', null);
      expr('a.string', null);

      expr('string(a.number)', '10', { a: { number: 10 } });
      expr('string(a.number)', null);
      expr('a.number', null);

      // inherited names must not leak into FEEL name resolution
      expr('a.constructor', null, { a: {} });
      expr('a.toString', null, { a: {} });
      expr('a.hasOwnProperty', null, { a: {} });
      expr('a.__proto__', null, { a: {} });
      expr('a.b.constructor', null, { a: { b: {} } });
      expr('a.b.toString', null, { a: { b: {} } });

      // Function constructor must not be reachable
      expr('a.constructor.name', null, { a: {} });
      expr('a.constructor.constructor.name', null, { a: {} });
      expr('a.constructor.constructor("return 1")', null, { a: {} });
      expr('a.constructor.constructor()', null, { a: {} });

      // own entries named like javascript special properties resolve as declared
      expr('a.constructor', 1, { a: { constructor: 1 } });
      expr('a.toString', 'stringified', { a: { toString: 'stringified' } });
      expr('a.__proto__', 2, { a: JSON.parse('{ "__proto__": 2 }') });

    });


    describe('FilterExpression', function() {

      expr('[1, 2, 3][-1]', 3);

      expr('[1, 2, 3][-3]', 1);

      expr('[1, 2, 3][-4]', null);

      expr('[1, 2, 3][1]', 1);

      expr('[1, 2, 3][3]', 3);

      expr('[1, 2, 3][0]', null);

      expr('[1, 2, 3][4]', null);

      expr('[1, 2, 3][1 + 2]', 3);

      expr('[1, 2, 3][1 + a]', 2, { a: 1 });

      expr('[1, 2, 3][a.b]', 2, { a: { b: 2 } });

      expr('[1, 2, 3][a[1]]', 2, { a: [ 2 ] });

      expr('[1, 2, 3][a()]', 2, {
        a() { return 2; }
      });

      expr('[1,2,3][true]', [ 1, 2, 3 ]);

      expr('[1,2,3][false]', []);

      expr('[1, 2, 3][ > 1 ]', [ 2, 3 ]);

      expr('[1, 2, 3][ ]1..4] ]', [ 2, 3 ]);

      expr('["a", "b"][ "b" ]', [ 'b' ]);

      expr('[1, 2][{ a: 10 }]', null);

      expr('null[false]', null);

      expr('null[true]', null);

      expr('null[1]', null);

      expr('true[1]', true);

      expr('"Foo"[1]', 'Foo');

      expr('false[1]', false);

      expr('100[1]', 100);

      expr('a[1]', { b: 'foo' }, {
        a: { b: 'foo' }
      });

      expr('a[ b > 10 ]', [ { b: 11 }, { b: 15 } ], {
        a: [
          { b: 5 },
          { b: 11 },
          { b: 15 }
        ]
      });

      expr('[1, 2, 3, 4][item > 2]', [ 3, 4 ]);

      expr('[{x:1, y:2}, {x:2, y:3}][x=1]', [ { x:1, y:2 } ]);

      expr('[{a: 1}, {a: 2}, {a: 3}][item.a >= 2]', [ { a: 2 }, { a: 3 } ]);
      expr('[{a: 1}, {a: 2}, {a: 3}][a >= 2]', [ { a: 2 }, { a: 3 } ]);

      expr('[{item: 1}, {item: 2}, {item: 3}][item >= 2]', [ { item: 2 }, { item: 3 } ]);

      expr('[ { x: 1, y: 2 }, { x: null, y: 3 } ][ x < 2 ]', [ { x: 1, y: 2 } ]);
      expr('[ { x: 1, y: 2 }, { y: 3 } ][ x < 2 ]', [ { x: 1, y: 2 } ]);

      expr('a[1]', null, { a: null });

      expr('a[1]', null);

      expr('a[date("2002-04-02")]', null);
      expr('a[@"2002-04-02"]', null);

      expr('[][a]', null, { a: 1 });

      expr('[][a]', [], { a: '1' });

      expr('["A", "B", "C"][i]', 'A', { i: 1 });
      expr('["A", "B", "C"][i]', 'C', { i: -1 });

      expr('["A", "B", "C"][a + b]', 'B', { a: 1, b: 1 });
      expr('["A", "B", "C"][a - b]', 'B', { a: 3, b: 1 });

      expr('["A", "B", "C"][a()]', 'B', {
        a() { return 2; }
      });

      expr('items[some t in item satisfies t = 1]', [
        [ 1 ]
      ], {
        items: [
          [ 1 ],
          [ 2 ]
        ]
      });

      expr('items[if (a = 1) then (= 1) else (=2)]', [
        [ 1 ]
      ], {
        a: 1,
        items: [
          [ 1 ],
          [ 2 ]
        ]
      });

      expr('items[item = 1 or item = 3]', [
        [ 1 ],
        [ 3 ]
      ], {
        items: [
          [ 1 ],
          [ 2 ],
          [ 3 ]
        ]
      });

      expr('items[item = 1 and item < 3]', [
        [ 1 ]
      ], {
        items: [
          [ 1 ],
          [ 2 ]
        ]
      });

    });


    describe('Literals', function() {

      expr('"foo"', 'foo');

      expr('"\\""', '"');
      expr('"\\n"', '\n');
      expr('"\\t"', '\t');
      expr('"\\r"', '\r');

      expr('"\\\\n"', '\\n');
      expr('"\\\\"', '\\');

      expr('"\\s"', '\\s');

      expr('"\\ud83d\\udc0e\\uD83D\\UDE00"', '🐎😀');
      expr('"\\U01F40E"', '🐎');
      expr('"\\\\uD83D\\u2661"', '\\uD83D♡');
      expr('"\\\\\\u27B3\\\\uDCA9"', '\\➳\\uDCA9');
      expr('"\\u1F4A9"', '💩');

      expr('-1', -1);

      expr('1.23e4', 1.23e4);
      expr('1.23E4', 1.23e4);
      expr('1.23e+4', 1.23e+4);
      expr('1.23e-4', 1.23e-4);

      expr('1e3', 1000);
      expr('1E3', 1000);
      expr('1e+3', 1000);
      expr('1e-3', 0.001);
      expr('-1e3', -1000);

      expr('1e309', null);
      expr('-1e309', null);
      expr('1e-400', 0);

      expr('[1, 2][1e309]', []);

      expr('false', false);

      expr('true', true);

      expr('.5', .5);

      expr('null', null);

    });


    describe('constant folding', function() {

      // folded literals evaluate like their parsed values
      expr('1 + 2', 3);
      expr('"foo" + "bar"', 'foobar');
      expr('true or false', true);

      // folded @"..." literals
      expr('@"10:30:00" instance of time', true);
      expr('@"2026-12-12T10:00:00" instance of date and time', true);
      expr('@"2026-12-12" instance of date', true);
      expr('@"P1D" instance of days and time duration', true);

      // invalid constant literals evaluate to null
      expr('@"nonsense"', null);
      expr('@"10:30:60"', null);

      // invalid constant constructor invocations evaluate to null
      expr('date("garbage")', null);
      expr('time("25:99:99")', null);
      expr('duration("P")', null);
      expr('date and time("garbage")', null);

    });


    describe('List', function() {

      expr('[]', []);

      expr('[1, a, 5 * 3]', [ 1, 2, 15 ], { a: 2 });

      expr('true[false]', []);

      expr('"foo"[false]', []);

      expr('100[false]', []);

    });


    describe('Context', function() {

      expr('{ a: [ { b: 1 }, { b: 2 } ].b }', { a: [ 1, 2 ] });

      expr('{🐎: "😀"}', { '🐎': '😀' });

      expr('{ "foo+bar((!!],foo": 10 }', { 'foo+bar((!!],foo': 10 });

      expr('{ "": 20 }', { '': 20 });

      expr('{ hello world: 10 }', { 'hello world': 10 });

      expr('{ hello  world: 10 }', { 'hello world': 10 });

      expr(`
        [
          {a: {b: [1]}},
          {a: {b: [2.1, 2.2]}},
          {a: {b: [3]}},
          {a: {b: [4, 5]}}
        ].a.b
      `, [ [ 1 ], [ 2.1, 2.2 ], [ 3 ], [ 4, 5 ] ]);

      expr(`
        [{b: [1]}, {b: [2.1,2.2]}, {b: [3]}, {b: [4, 5]}].b
      `, [ [ 1 ], [ 2.1, 2.2 ], [ 3 ], [ 4, 5 ] ]);

      expr(`
        {
          a: 1,
          b: a + 1
        }
      `, { a: 1, b: 2 });

    });


    describe('DateTime', function() {

      expr('date and time()', null);

    });


    describe('Name', function() {

      expr('a + b', 1, { 'a + b': 1 });

      expr('a +', 1, { 'a +': 1 });

      expr('a+b', 1, { 'a + b': 1 });

      expr('a  b c*d', 1, { 'a  b c*d': 1 });

      expr('Mike\'s age + walt\'s age - average age' , 40, { 'Mike\'s age + walt\'s age': 90, 'average age': 50 });

      expr('"šomeÚnicodeŠtriňg"', 'šomeÚnicodeŠtriňg');

      expr('"横綱"', '横綱');

    });


    describe('VariableName', function() {

      describe('special name overrides', function() {

        expr(`
          {
            foo: date and time,
            bar: date,
            date and time: 10,
            date: 100,
            sum: date and time + date
          }
        `, {
          'foo': 'DATE AND TIME',
          'bar': 'DATE',
          'date and time': 10,
          'date': 100,
          'sum': 110
        }, {
          'date and time': 'DATE AND TIME',
          'date': 'DATE'
        });

      });


      describe('built-in function overrides', function() {

        expr('date', '13-11-1996', { date: '13-11-1996' });

        // if you override a variable, bad things can happen
        expr('date("2020-07-31")', null, { date: '13-11-1996' });

        expr('abs(-1)', 'absolute of -1', {
          abs(num) {
            return `absolute of ${num}`;
          }
        });

      });


      describe('<camunda> dialect', function() {

        expr('`foo`', 'result', { 'foo': 'result' }, 'camunda');

        expr(
          '`expr statement = 1 () - 2`',
          'result',
          { 'expr statement = 1 () - 2' : 'result' },
          'camunda'
        );

        expr(
          'foo.`bar`',
          'result',
          { 'foo' : { 'bar' : 'result' } },
          'camunda'
        );

      });


      describe('special javascript names', function() {

        // inherited names must not leak into FEEL name resolution
        expr('constructor', null, {});
        expr('toString', null, {});
        expr('__proto__', null, {});

        // own entries named after javascript internals resolve as declared
        expr('constructor', 'acme', { constructor: 'acme' });

        class Service {

          get status() {
            return 'up';
          }

          restart() {
            return 'restarted';
          }
        }

        // getters are resolved
        expr('svc.status', 'up', { svc: new Service() });

        // methods are not
        expr('svc.restart', null, { svc: new Service() });


        describe('`__proto__` as data', function() {

          function evaluateContext(expression) {
            const { value } = evaluate(expression, {});

            expect(Object.getPrototypeOf(value)).to.equal(Object.prototype);

            return value;
          }


          it('context entry', function() {

            // when
            const value = evaluateContext('{ "__proto__": { a: 1 }, b: __proto__ }');

            // then
            expect(Object.keys(value)).to.eql([ '__proto__', 'b' ]);
            expect(value.a).to.be.undefined;
            expect(value.b).to.eql({ a: 1 });
          });


          it('positional function parameter', function() {

            // when
            const value = evaluateContext('(function(__proto__) { b: __proto__ })({ a: 1 })');

            // then
            expect(value).to.eql({ b: { a: 1 } });
          });


          it('named function parameter', function() {

            // when
            const value = evaluateContext('(function(__proto__) { b: __proto__ })(__proto__: { a: 1 })');

            // then
            expect(value).to.eql({ b: { a: 1 } });
          });


          it('omitted named function parameter', function() {

            // when
            const { value } = evaluate('(function(a, __proto__) __proto__)(a: 1)', {});

            // then
            expect(value).to.be.null;
          });

        });

      });

    });

  });


  describe('unaryTest', function() {

    unary(0, '< 5', true);
    unary(5, '< 5', false);

    unary(0, '<= 5', true);
    unary(5, '<= 5', true);

    unary(0, '> 5', false);
    unary(5, '> 5', false);

    unary(0, '>= 5', false);
    unary(5, '>= 5', true);

    unary(0, '= 5', false);
    unary(5, '= 5', true);

    unary(0, '!= 5', true);
    unary(5, '!= 5', false);

    unary(5, '5', true);

    unary({
      '?': 5,
      a: 5
    }, 'a', true);

    unary(-5.312, '-5.312', true);

    unary(-5.312, '>-5.312', false);

    unary(-5.312, '<-5.312', false);

    unary(5, '>= 3, < 10', true);

    unary(5, '3, < -1', false);

    unary(5, '-', true);

    unary(5, '1, 5', true);

    unary(5, '1, 4', false);

    unary(5, '1, [2..5]', true);

    unary(5, '[1, 5], false', true);

    unary(5, '? * 2 = 10', true);

    unary({}, 'false', false);

    unary(null, 'null', true);
    unary(null, '= null', true);
    unary(null, '[null]', true);
    unary(null, '> 20', false);
    unary(null, '? > 20', true);

    unary(null, '> 20', false);
    unary(null, '? > 20', true);

    unary(null, '= "A"', false);
    unary(null, '> 5', false);
    unary(null, 'not (> 5)', true);
    unary(null, '[1..10], null', true);
    unary(null, '> true', false);

    unary(null, '> 5, = null', true);
    unary(null, '> 5 and = null', false);
    unary(null, 'not(= null)', false);

    unary(null, 'null > 20', true);
    unary(null, 'not(null > 20)', false);

    unary(null, '3 > 1', true);

    unary(null, 'true', false);
    unary(null, 'false', false);

    unary(false, 'false', true);
    unary(true, 'true', true);
    unary(null, '1 + null', true);

    // cf. https://github.com/nikku/feelin/issues/121
    // the result of the expression <some ...> is matched to the input value
    // <null> testing for equality
    unary(null, 'some x in null satisfies true', true);
    unary(null, 'some x in [] satisfies true', false);
    unary([ true ], 'some x in ? satisfies true', true);
    unary(true, 'some x in ? satisfies true', false);
    unary([ false ], 'some x in ? satisfies true', true);
    unary(false, 'some x in ? satisfies true', false);


    describe('Interval', function() {

      unary(4, '[4..6]', true);
      unary(6, '[4..6]', true);

      unary(4, '[6..4]', true);
      unary(6, '[6..4]', true);

      unary(4, ']4..6[', false);
      unary(6, ']4..6[', false);

      unary(4, ']6..4[', false);
      unary(6, ']6..4[', false);

      unary(4, '(4..6)', false);
      unary(6, '(4..6)', false);

      unary(4, '(6..4)', false);
      unary(6, '(6..4)', false);

      unary({ a: { b: 6 }, '?': 6 }, '(6..4)', false);

    });


    describe('negation', function() {

      unary({ '?': {} }, 'not(true)', true);

      unary({ '?': {} }, 'not(false)', true);

      unary(5, 'not(1, 2, 3)', true);

      unary(5, 'not([5..6], 1)', false);

      unary(5, 'not(null)', true);

      unary({ '?': {} }, 'not(null)', true);

      unary({ '?': {} }, 'not(0)', true);

      unary({ '?': {} }, 'not(1)', true);

      unary({ '?': {} }, 'not("true")', true);

      unary(null, 'not(null)', false);
      unary(null, 'not("someValue", null)', false);

      unary('someValue', 'not("someValue", null)', false);
      unary('otherValue', 'not("someValue", null)', true);

      unary('value1', 'not("value1", "value2")', false);
      unary('value1', 'not("value2", "value3")', true);

    });


    describe('<camunda> dialect', function() {

      unary({ '?': 3, 'foo': 3 }, '`foo`', true, 'camunda');

    });

  });


  describe('comments', function() {

    expr('1 + /* 1 + */ 1', 2);

    expr(`1 + // eol comment
                1`, 2);

    expr(`1 + // eol comment
                1`, 2);

    expr(`/*
               some intro waffle
               */
              1 + 1 // and stuff`, 2);

  });


  describe('properties', function() {

    expr('[1..10].start included or false', true);


    describe('Range', function() {

      expr('[1..10].start included', true);
      expr('[1..10].end included', true);
      expr('(1..10].start included', false);
      expr('[1..10).end included', false);
      expr(']1..10].start included', false);
      expr('[1..10[.end included', false);

      expr('[1..10].start', 1);
      expr('[1..10].end', 10);

      expr('[a..10].start', null, { a: null });
      expr('[a..10].start included', false, { a: null });

      expr('[1..a].end', null, { a: null });
      expr('[1..a].end included', false, { a: null });

      expr('(> 10).start included', false);
      expr('(> 10).end included', false);
      expr('(> 10).start', 10);
      expr('(> 10).end', null);

      expr('(>= 10).start included', true);
      expr('(>= 10).start', 10);

      expr('(< 10).start included', false);
      expr('(< 10).end included', false);
      expr('(< 10).start', null);
      expr('(< 10).end', 10);

      expr('(<= 10).end included', true);
      expr('(<= 10).end', 10);

    });


    describe('DateAndTime', function() {

      expr('time("10:30:00+05:00").time offset = @"PT5H"', true);

    });

  });


  describe('equality', function() {

    expr('false = 0', null);

    expr('false = null', false);

    expr('true = 1', null);

    expr('0 = 0.00', true);

    expr('100 = null', false);

    expr('-0 = 0', true);

    expr('12300 = 1.23e4', true);
    expr('12300 = 1.23e+4', true);

    expr('[1,2,3] = [1,2,3]', true);

    expr('[1] = [2]', false);

    expr('[] = null', false);

    expr('[] = 0', null);

    expr('{} = {}', true);

    expr('{foo: "bar", bar: "baz"} = {foo: "bar", bar: "baz"}', true);

    expr('{foo: "bar"} = {"foo": "bar"}', true);

    expr('{} = null', false);

    expr('{} = []', null);

    expr('[1,2,[3, 4]] = [1,2,[3, 4]]', true);

    expr('{a: {c: "bar", b: "foo"}} = {a: {b: "foo", c: "bar"}}', true);

    expr('[{b: [1]}, {b: [2.1,2.2]}, {b: [3]}, {b: [4, 5]}].b = [[1], [2.1, 2.2], [3], [4, 5]]', true);

    expr('date and time("2012-12-24") = date and time("2012-12-24T00:00:00")', true);

    expr(`
      date and time("2018-12-08T00:00:00+00:00") = date and time("2018-12-08T00:00:00@Etc/UTC")
    `, true);

    expr(`
      @"2002-04-02T12:00:00@Australia/Melbourne" = @"2002-04-02T12:00:00@Australia/Melbourne"
    `, true);

    expr(`
      @"2002-04-02T12:00:00@Australia/Melbourne" = @"2002-04-02T12:00:00@Australia/Sydney"
    `, true);

    expr(`
      @"23:00:50@Australia/Melbourne" = @"23:00:50@Australia/Melbourne"
    `, true);

    expr(`
      @"23:00:50@Australia/Melbourne" = @"23:00:50@Australia/Sydney"
    `, true);

    expr('@"2002-04-02T23:00:00-04:00" = @"2002-04-03T02:00:00-01:00"', true);
    expr('@"2002-04-02T12:00:00-01:00" = @"2002-04-02T17:00:00+04:00"', true);

    expr('date(year:2017,month:08,day:30) = date("2017-08-30")', true);

    expr('date("2018-12-08") = date("2018-12-08")', true);

    expr('time("00:01") = time("00:01:00")', true);

    expr('time("10:30:00+01:00") = time("10:30:00@Europe/Paris")', true);

    expr('@"2002-04-02T12:00:00-01:00" = @"2002-04-02T17:00:00+04:00"', true);

    expr('@"23:00:50" = @"23:00:50Z"', false);
    expr('@"23:00:50" = @"23:00:50"', true);
    expr('@"23:00:50z" = @"23:00:50Z"', true);

    expr('(> 5) = (5 .. null_value]', true, { null_value: null });

    expr('(>= 5) = [5 .. null_value]', true, { null_value: null });

    expr('(5..10) = ]5 .. 10[', true);

    exprSkip('(< 10) = (null..10)', false);
    exprSkip('(<= 10) = (null..10]', false);
    exprSkip('(> 10) = (10..null)', false);
    exprSkip('(>= 10) = [10..null)', false);

    exprSkip('(=10) = [10..10]', false);
    exprSkip('(=10) = (=10)', true);
    exprSkip('(!=10) = (!=10)', true);

  });


  describe('evaluation context', function() {

    it('should not share values', function() {

      // given
      const list = [ { a: 1, b: [ 'foo', null ] }, 2, 'bar' ];

      // when
      const output = evaluate('list', { list });

      // then
      expect(output.value).to.eql(list);

      expect(output.value).not.to.equal(list);
      expect(output.value[0]).not.to.equal(list[0]);
      expect(output.value[0].b).not.to.equal(list[0].b);
    });


    it('should not read unreferenced entries', function() {

      // given
      const context = {
        a: 1,
        b: {
          get c() {
            throw new Error('b.c accessed');
          }
        }
      };

      // when
      const output = evaluate('a', context);

      // then
      expect(output.value).to.eql(1);
    });


    it('should read self-referencing context', function() {

      // given
      const a = { b: 1 };

      a.self = a;

      // when
      const output = evaluate('a.self.self.b', { a });

      // then
      expect(output.value).to.eql(1);
    });


    describe('should not copy coerced values again', function() {

      it('when reading an alias', function() {

        // given
        const x = [ 1, 2 ];

        // when
        const output = evaluate('{ a: x, b: a, c: b }', { x });

        // then
        const { a, b, c } = output.value;

        expect(a).not.to.equal(x);
        expect(b).to.equal(a);
        expect(c).to.equal(a);
      });


      it('when passing through function parameters', function() {

        // given
        const x = [ 1, 2 ];

        // when
        const output = evaluate(
          '[ x, (function(l) (function(m) m)(l))(x) ]',
          { x }
        );

        // then
        const [ first, second ] = output.value;

        expect(first).not.to.equal(x);
        expect(second).to.equal(first);
      });


      it('when reading an iteration variable', function() {

        // given
        const x = [ { id: 1 }, { id: 2 } ];

        // when
        const output = evaluate('[ x, for i in x return i ]', { x });

        // then
        const [ list, iterated ] = output.value;

        expect(iterated).to.have.length(2);
        expect(iterated[0]).to.equal(list[0]);
        expect(iterated[1]).to.equal(list[1]);

        expect(list[0]).not.to.equal(x[0]);
      });

    });

  });


  describe('implicit conversion', function() {

    expr('3[item > 2]', [ 3 ]);

    expr('contains(["foobar"], "of")', false);

    expr('append("foo", "bar")', [ 'foo', 'bar' ]);

  });


  describe('comparison', function() {

    expr('1 = [1]', true);

    expr('[ 1 ] = 1', true);

    expr('[ "A" ] = "A"', true);

    expr('[ 1, 2, { foo: "FOO" } ] = [ 1, 2, { foo: "FOO" } ]', true);

    expr('null < 2', null);
    expr('2 < null', null);

    expr('null > 2', null);
    expr('2 > null', null);

    expr('1 > true', null);
    expr('1 >= true', null);
    expr('1 < true', null);
    expr('1 <= true', null);
    expr('null > true', null);
    expr('true >= true', null);
    expr('null in (> true, 1)', null);

  });


  describe('function invocation', function() {

    expr('non_existing_function()', null);

    expr('123()', null);

    expr('@"2012-12-24"()', null);

    expr('false()', null);
    expr('true()', null);

    expr('"abs"(-1)', null);

  });


  describe('error handling', function() {

    describe('should throw Error on syntax errors', function() {

      const _it = it;

      function verifyError({ it = _it, error, fn, expectedMessage }) {

        it(error, () => {
          let error;

          try {
            fn();
          } catch (err) {
            error = err;
          }

          expect(error).to.exist;
          expect(error).to.have.keys([ 'position', 'input' ]);

          const actualMessage =
            `${error.message} parsing <${error.input}> at [${error.position.from}, ${error.position.to}]`;

          expect(actualMessage, 'error message').to.eql(expectedMessage);
        });
      }

      verifyError({
        error: 'bogus statement',
        fn: () => evaluate('1 * #3'),
        expectedMessage: 'Unrecognized token in <ArithmeticExpression> parsing <#> at [4, 5]'
      });


      verifyError({
        error: 'multiple expressions',
        fn: () => evaluate('1 2 3'),
        expectedMessage: 'Unrecognized token in <Expression> parsing <2> at [2, 3]'
      });


      verifyError({
        error: 'empty expression',
        fn: () => evaluate(''),
        expectedMessage: 'Incomplete <Expression> parsing <> at [0, 0]'
      });


      verifyError({
        error: 'incomplete if expression',
        fn: () => evaluate('if true'),
        expectedMessage: 'Incomplete <IfExpression> parsing <> at [7, 7]'
      });


      verifyError({
        error: 'broken if expression',
        fn: () => evaluate('if true { a: 10 }'),
        expectedMessage: 'Unrecognized token <Context> in <IfExpression> parsing <{ a: 10 }> at [8, 17]'
      });


      verifyError({
        error: 'empty unary tests',
        fn: () => unaryTest(''),
        expectedMessage: 'Incomplete <UnaryTests> parsing <> at [0, 0]'
      });

    });


    it('should NOT throw Error on null extraction', function() {

      expect(() => {
        evaluate('for i in null return i');
      }).not.to.throw();
    });


    it('should NOT throw Error on iteration over huge range', function() {

      // when
      const {
        value,
        warnings
      } = evaluate(`for i in 1..${ '9'.repeat(300) } return i`);

      // then
      expect(value).to.be.null;
      expect(warnings).to.have.length(1);
      expect(warnings[0].type).to.eql('UNSUPPORTED');
    });


    for (const [ start, end ] of [
      [ -1e308, 1e308 ],
      [ 1e308, 1e308 ],
      [ 2 ** 53, 2 ** 53 + 4 ],
      [ -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER ],
      [ Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER ],
      [ -1, Number.MAX_SAFE_INTEGER ],
      [ 1, Infinity ],
      [ -Infinity, 1 ],
      [ NaN, 1 ],
      [ 1, NaN ]
    ]) {

      it(`should NOT throw Error on iteration over unsafe range <${ start }..${ end }>`, function() {

        // when
        const {
          value,
          warnings
        } = evaluate('for i in start..end return i', { start, end });

        // then
        expect(value).to.be.null;
        expect(warnings).to.have.length(1);
        expect(warnings[0].type).to.eql('UNSUPPORTED');
      });
    }

  });


  describe('check', function() {

    const items = [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 ];

    const nested = [ [ [ 1, 2 ], [ 3, 4 ] ], [ [ 5, 6 ], [ 7, 8 ] ] ];

    const limit = (maxCalls) => {
      let calls = 0;

      return () => {
        if (++calls > maxCalls) {
          throw new Error('limit exceeded');
        }
      };
    };

    const limitAfterStart = (maxCalls) => {
      const check = limit(maxCalls);

      let started = false;

      return {
        start: () => (started = true),
        check: () => started && check()
      };
    };


    for (const expression of [
      'for a in 1..100 return a',
      'for a in items, b in items return a',
      'for a in 1..6, b in [] return a',
      'for a in 1..3 return for b in 1..3 return b',
      'for a in 1..6 return partial[-1]',
      'for a in 1..4 return contexts.a',
      'for a in 1..4 return items["a"]',
      'some a in 1..100 satisfies false',
      'every a in 1..100 satisfies true',
      'contexts[item.a > 100]',
      '100 in contexts',
      '100 in ranges',
      'items = items',
      'nested = nested',
      'nested instance of list<list<list<number>>>',
      'flatten(nested)',
      'union(lists)',
      'string(nested)',
      'distinct values([ { a: 1 }, { a: 2 }, { a: 3 }, { a: 4 } ])',
      '{ a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1, i: 1, j: 1, k: 1 }',
      '{ a: function() 1, b: function() a() + a(), c: function() b() + b(), d: c() + c() + c() }.d'
    ]) {

      it(`should stop <${ expression }>`, function() {

        // given
        const { start, check } = limitAfterStart(10);

        const context = {
          items,
          contexts: [ 0, ...items ].map(a => ({ a })),
          ranges: evaluate('for a in 0..10 return [a..a]').value,
          nested,
          lists: [ 0, ...items ].map(a => [ a ]),
          start
        };

        // when
        const fn = () => evaluate(`if start() then ${ expression } else null`, context, undefined, { check });

        // then
        expect(fn).to.throw('limit exceeded');
      });

    }


    for (const expression of [
      'some a in flags satisfies if a then not(start()) else false',
      'every a in flags satisfies if a then start() else true',
      'some a in 1..11, b in [ if a = 11 then start() else true ] satisfies true'
    ]) {

      it(`should stop during iteration <${ expression }>`, function() {

        // given
        const { start, check } = limitAfterStart(10);

        const context = {
          flags: [ true, ...items.map(_ => false), false, false ],
          start
        };

        // when
        const fn = () => evaluate(expression, context, undefined, { check });

        // then
        expect(fn).to.throw('limit exceeded');
      });

    }


    for (const [ name, fn ] of Object.entries({ evaluate, unaryTest })) {

      it(`should stop parsing <${ name }>`, function() {

        // given
        const expression = `[${ items.join(',') }]`;

        // when
        const run = () => fn(expression, {}, undefined, { check: limit(10) });

        // then
        expect(run).to.throw('limit exceeded');
      });

    }


    it('should stop unaryTest', function() {

      // given
      const { start, check } = limitAfterStart(0);

      // when
      const fn = () => unaryTest('start() and count(items) > 5', { '?': 1, items, start }, undefined, { check });

      // then
      expect(fn).to.throw('limit exceeded');
    });


    it('should not affect result', function() {

      // when
      const { value } = evaluate('for a in items return a', { items }, undefined, { check() {} });

      // then
      expect(value).to.eql(items);
    });


    it('should apply to nested evaluation', function() {

      // given
      const context = {
        nested: () => evaluate('for a in 1..11 return a').value
      };

      // when
      const fn = () => evaluate('nested()', context, undefined, { check: limit(10) });

      // then
      expect(fn).to.throw('limit exceeded');
    });


    it('should not apply to later evaluation', function() {

      // given
      expect(
        () => evaluate('for a in 1..11 return a', {}, undefined, { check: limit(10) })
      ).to.throw('limit exceeded');

      // when
      const { value } = evaluate('count(for a in 1..11 return a)');

      // then
      expect(value).to.eql(11);
    });

  });


  describe('warnings', function() {

    describe('should indicate warning', function() {

      it('INVALID_ARGUMENTS on constant constructor without parameters', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date and time()');

        // then
        expect(value).to.be.null;
        expect(warnings).to.have.length(1);
        expect(warnings[0].type).to.eql('INVALID_ARGUMENTS');
      });


      it('INVALID_ARGUMENTS on constant constructor with invalid literal', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date and time("garbage")');

        // then
        expect(value).to.be.null;
        expect(warnings).to.have.length(1);
        expect(warnings[0].type).to.eql('INVALID_ARGUMENTS');
      });


      it('INVALID_ARGUMENTS on invalid @ literal', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('@"nonsense"');

        // then
        expect(value).to.be.null;
        expect(warnings).to.have.length(1);
        expect(warnings[0].type).to.eql('INVALID_ARGUMENTS');
      });


      it('INVALID_TYPE on range with incompatible bounds', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('[ 1 .. "a" ]');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: 'Can\'t create range from \'1\' to \'"a"\'',
            type: 'INVALID_TYPE',
            position: { from: 0, to: 12 },
            details: {
              template: 'Can\'t create range from {start} to {end}',
              values: {
                start: 1,
                end: 'a'
              }
            }
          }
        ]);
      });


      for (const expression of [
        'for i in 1 .. "a" return i',
        '1 in [ 1 .. "a" ]',
        '2 between 1 and "a"',
        '1 > true',
        '[ 1 ][ item > true ]'
      ]) {

        it(`INVALID_TYPE on range with incompatible bounds <${ expression }>`, function() {

          // when
          const {
            warnings
          } = evaluate(expression);

          // then
          expect(warnings).to.have.length(1);
          expect(warnings[0].type).to.eql('INVALID_TYPE');
        });

      }


      it('INVALID_TYPE on unary test with incompatible range bounds', function() {

        // when
        const {
          value,
          warnings
        } = unaryTest('> true', { '?': 1 });

        // then
        expect(value).to.be.false;
        expect(warnings).to.have.length(1);
        expect(warnings[0].type).to.eql('INVALID_TYPE');
      });


      for (const expression of [
        'for i in 1 .. null return i',
        'for i in null .. 1 return i',
        'for i in null .. null return i',
        'for i in "aa" .. "c" return i',
        'for i in @"2021-01-01" .. @"2021-01-02" return i'
      ]) {

        it(`UNSUPPORTED on iteration over range <${ expression }>`, function() {

          // when
          const {
            value,
            warnings
          } = evaluate(expression);

          // then
          expect(value).to.be.null;
          expect(warnings).to.have.length(1);
          expect(warnings[0].type).to.eql('UNSUPPORTED');
        });

      }


      it('NO_VARIABLE_FOUND', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('x');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: "Variable 'x' not found",
            type: 'NO_VARIABLE_FOUND',
            position: { from: 0, to: 1 },
            details: {
              template: "Variable 'x' not found",
              values: {}
            }
          }
        ]);
      });


      it('NO_CONTEXT_ENTRY_FOUND in context', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('{ a: 10 }.x');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: "Key 'x' not found in '{...}'",
            type: 'NO_CONTEXT_ENTRY_FOUND',
            position: { from: 10, to: 11 },
            details: {
              template: "Key 'x' not found in {target}",
              values: {
                target: { a: 10 }
              }
            }
          }
        ]);
      });


      it('NO_PROPERTY_FOUND in number', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('1.x');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: "Property 'x' not found in '1'",
            type: 'NO_PROPERTY_FOUND',
            position: { from: 2, to: 3 },
            details: {
              template: "Property 'x' not found in {target}",
              values: {
                target: 1
              }
            }
          }
        ]);
      });


      it('NO_PROPERTY_FOUND for built-in named property', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('null.string');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: "Property 'string' not found in 'null'",
            type: 'NO_PROPERTY_FOUND',
            position: { from: 5, to: 11 },
            details: {
              template: "Property 'string' not found in {target}",
              values: {
                target: null
              }
            }
          }
        ]);
      });


      it('INVALID_TYPE for basic arithmetic', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('"foo" + 10');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_TYPE',
            message: "Can't add '10' to '\"foo\"'",
            position: { from: 6, to: 7 },
            details: {
              template: "Can't add {right} to {left}",
              values: {
                left: 'foo',
                right: 10
              }
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS for a fractional month result', function() {
        const { value, warnings } = evaluate('0.5 * duration("P1M")');

        expect(value).to.be.null;
        expect(warnings[0].type).to.eql('INVALID_ARGUMENTS');
        expect(warnings[0].message).to.eql("Can't multiply '0.5' by 'P1M'");
      });


      it('INVALID_ARGUMENTS for a sub-nanosecond result', function() {
        const { value, warnings } = evaluate('duration("PT0.000000001S") * 0.5');

        expect(value).to.be.null;
        expect(warnings[0].type).to.eql('INVALID_ARGUMENTS');
      });


      it('INVALID_TYPE for array arithmetic', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('[1, 2] * 3');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_TYPE',
            message: "Can't multiply '3' to '[2 items]'",
            position: { from: 7, to: 8 },
            details: {
              template: "Can't multiply {right} to {left}",
              values: {
                left: [ 1, 2 ],
                right: 3
              }
            }
          }
        ]);
      });


      it('INVALID_TYPE for date arithmetic', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('@"2025-12-12" ** 10');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_TYPE',
            message: "Can't exponentiate '10' to '2025-12-12'",
            position: { from: 14, to: 16 },
            details: {
              template: "Can't exponentiate {right} to {left}",
              values: {
                right: 10,
                left: date('2025-12-12')
              }
            }
          }
        ]);
      });


      it('INVALID_TYPE for mixed-kind duration arithmetic', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('duration("P1Y") + duration("P1D")');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_TYPE',
            message: "Can't add 'P1D' to 'P1Y'",
            position: { from: 16, to: 17 },
            details: {
              template: "Can't add {right} to {left}",
              values: {
                left: duration('P1Y'),
                right: duration('P1D')
              }
            }
          }
        ]);
      });


      it.skip('NOT_COMPARABLE for basic comparison');


      it.skip('NOT_COMPARABLE for <between> comparison');


      it.skip('NOT_COMPARABLE for <in> comparison');


      it('NOT_CALLABLE for non-function', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('x()', { x: 5 });

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'NO_FUNCTION_FOUND',
            message: "Cannot invoke '5'",
            position: { from: 0, to: 3 },
            details: {
              template: 'Cannot invoke {target}',
              values: {
                target: 5
              }
            }
          }
        ]);
      });


      it('FUNCTION_INVOCATION_FAILURE on array args mis-match', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('not(1, 2)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.have.length(1);

        expect(warnings[0]).to.deep.include({
          type: 'FUNCTION_INVOCATION_FAILURE',
          message: "Cannot invoke 'function(negand)' with parameters '[2 items]'",
          position: { from: 0, to: 9 }
        });

        expect(warnings[0].details.values).to.have.keys('target', 'params');
      });


      it('FUNCTION_INVOCATION_FAILURE on named parameter mis-match', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('not(foo: 1)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.have.length(1);

        expect(warnings[0]).to.deep.include({
          type: 'FUNCTION_INVOCATION_FAILURE',
          message: "Cannot invoke 'function(negand)' with parameters '{...}'",
          position: { from: 0, to: 11 }
        });

        expect(warnings[0].details.values).to.have.keys('target', 'params');
      });


      it('FUNCTION_INVOCATION_FAILURE on date fn args mis-match', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(1, 2, 3, 4, 5, 6)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.have.length(1);

        expect(warnings[0]).to.deep.include({
          type: 'FUNCTION_INVOCATION_FAILURE',
          message: "Cannot invoke 'function(year, month, day, from)' with parameters '[6 items]'",
          position: { from: 0, to: 22 }
        });

        expect(warnings[0].details.values).to.have.keys('target', 'params');
      });


      it('FUNCTION_INVOCATION_FAILURE on date fn named parameter mis-match', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(foo: 1)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.have.length(1);

        expect(warnings[0]).to.deep.include({
          type: 'FUNCTION_INVOCATION_FAILURE',
          message: "Cannot invoke 'function(year, month, day, from)' with parameters '{...}'",
          position: { from: 0, to: 12 }
        });

        expect(warnings[0].details.values).to.have.keys('target', 'params');
      });


      it('INVALID_ARGUMENTS on date(year, month, day, from)', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(2016, 1, 15, 100)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: 'date(year, month, day) does not accept a <from> argument',
            position: { from: 0, to: 22 },
            details: {
              template: 'date(year, month, day) does not accept a <from> argument',
              values: {}
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on non-number month or day', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(2017, null, 1)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: 'date(year, month, day) expects <month> and <day> to be numbers',
            position: { from: 0, to: 19 },
            details: {
              template: 'date(year, month, day) expects <month> and <day> to be numbers',
              values: {}
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on out-of-range date components', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(2017, 13, 31)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: "'2017', '13', '31' is not a valid date",
            position: { from: 0, to: 18 },
            details: {
              template: '{year}, {month}, {day} is not a valid date',
              values: {
                year: 2017,
                month: 13,
                day: 31
              }
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on non-number time minute or second', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('time(12, null, 0)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: 'time(hour, minute, second) expects <minute> and <second> to be numbers',
            position: { from: 0, to: 17 },
            details: {
              template: 'time(hour, minute, second) expects <minute> and <second> to be numbers',
              values: {}
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on non-duration time offset', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('time(12, 0, 0, 5)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: 'time(hour, minute, second, offset) expects <offset> to be a duration',
            position: { from: 0, to: 17 },
            details: {
              template: 'time(hour, minute, second, offset) expects <offset> to be a duration',
              values: {}
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on out-of-range time components', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('time(25, 0, 0)');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: "'25', '0', '0' is not a valid time",
            position: { from: 0, to: 14 },
            details: {
              template: '{hour}, {minute}, {second} is not a valid time',
              values: {
                hour: 25,
                minute: 0,
                second: 0
              }
            }
          }
        ]);
      });


      it('INVALID_ARGUMENTS on flatten(list) with list containing itself', function() {

        // given
        const list = [ 1 ];
        list.push([ list ]);

        // when
        const {
          value,
          warnings
        } = evaluate('flatten(list)', { list });

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            type: 'INVALID_ARGUMENTS',
            message: 'flatten(list) does not accept a cyclic list',
            position: { from: 0, to: 13 },
            details: {
              template: 'flatten(list) does not accept a cyclic list',
              values: {}
            }
          }
        ]);
      });


      for (const [ expression, values ] of [
        [ '1e309', { literal: '1e309' } ],
        [ '-1e309', { literal: '-1e309' } ],
        [ '9'.repeat(400), { literal: '9'.repeat(400) } ],
        [ 'number("1e309")', { from: '1e309' } ],
        [ 'number("-1e309")', { from: '-1e309' } ],
        [ 'number("Infinity")', { from: 'Infinity' } ]
      ]) {

        it(`UNSUPPORTED on out of range number <${ expression }>`, function() {

          // when
          const { value, warnings } = evaluate(expression);

          // then
          expect(value).to.be.null;
          expect(warnings).to.have.length(1);
          expect(warnings[0].type).to.eql('UNSUPPORTED');
          expect(warnings[0].message).to.eql(`Can't represent number '"${ Object.values(values)[0] }"'`);
          expect(warnings[0].details.values).to.eql(values);
        });
      }


      for (const [ expression, operator, left, right ] of [
        [ '1e308 + 1e308', '+', 1e308, 1e308 ],
        [ '-1e308 - 1e308', '-', -1e308, 1e308 ],
        [ '1e308 * 10', '*', 1e308, 10 ],
        [ '1e308 / 0.1', '/', 1e308, 0.1 ],
        [ '0 ** -1', '**', 0, -1 ],
        [ '(-8) ^ 0.5', '^', -8, 0.5 ]
      ]) {

        it(`UNSUPPORTED on out of range result <${ expression }>`, function() {

          // when
          const { value, warnings } = evaluate(expression);

          // then
          expect(value).to.be.null;
          expect(warnings).to.have.length(1);
          expect(warnings[0].type).to.eql('UNSUPPORTED');
          expect(warnings[0].message).to.eql(`Can't represent result of '${ left }' ${ operator } '${ right }'`);
          expect(warnings[0].details.values).to.eql({ left, right });
        });
      }


      for (const expression of [
        'sum([ 1e308, 1e308 ])',
        'product(1e308, 10)',
        'exp(710)',
        'exp(number: 710)',
        'floor(1.5, 309)'
      ]) {

        it(`UNSUPPORTED on out of range result <${ expression }>`, function() {

          // when
          const { value, warnings } = evaluate(expression);

          // then
          expect(value).to.be.null;
          expect(warnings).to.have.length(1);
          expect(warnings[0].type).to.eql('UNSUPPORTED');
          expect(warnings[0].message).to.eql('Can\'t represent result');
        });
      }


      for (const [ expression, expectedValue ] of [
        [ 'limit', Infinity ],
        [ '5 < limit', true ],
        [ 'getLimit()', Infinity ],
        [ 'get value(config, "limit")', Infinity ]
      ]) {

        it(`should NOT warn on infinite number provided by caller <${ expression }>`, function() {

          // given
          const context = {
            limit: Infinity,
            getLimit: () => Infinity,
            config: { limit: Infinity }
          };

          // when
          const { value, warnings } = evaluate(expression, context);

          // then
          expect(value).to.eql(expectedValue);
          expect(warnings).to.be.empty;
        });
      }


      it('should NOT warn on out of range number that is not evaluated', function() {

        // when
        const { value, warnings } = evaluate('if true then 1 else 1e309');

        // then
        expect(value).to.eql(1);
        expect(warnings).to.be.empty;
      });


      it('UNSUPPORTED on out of range index', function() {

        // when
        const { value, warnings } = evaluate('[ 1, 2 ][1e309]');

        // then
        expect(value).to.eql([]);
        expect(warnings.map(({ type }) => type)).to.eql([ 'UNSUPPORTED' ]);
      });


      it('UNSUPPORTED on nested out of range number', function() {

        // when
        const { value, warnings } = evaluate('{ a: [ 1e309, 1 ] }');

        // then
        expect(value).to.eql({ a: [ null, 1 ] });
        expect(warnings.map(({ type }) => type)).to.eql([ 'UNSUPPORTED' ]);
      });


      it('UNSUPPORTED on out of range number in unary test', function() {

        // when
        const { value, warnings } = unaryTest('< 1e309', { '?': 5 });

        // then
        expect(value).to.eql(false);
        expect(warnings.map(({ type }) => type)).to.eql([ 'UNSUPPORTED' ]);
      });


      it('UNSUPPORTED on out of range result in index', function() {

        // when
        const { value, warnings } = evaluate('[ 1, 2 ][1e308 * 10]');

        // then
        expect(value).to.eql([]);
        expect(warnings.map(({ type }) => type)).to.eql([ 'UNSUPPORTED' ]);
      });


      it('UNSUPPORTED on out of range result in unary test', function() {

        // when
        const { value, warnings } = unaryTest('< 1e308 * 10', { '?': 5 });

        // then
        expect(value).to.eql(false);
        expect(warnings.map(({ type }) => type)).to.eql([ 'UNSUPPORTED' ]);
      });


      it('UNSUPPORTED', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('function() external {}');

        // then
        expect(value).to.be.null;

        expect(warnings).to.eql([
          {
            message: 'External functions are not supported',
            type: 'UNSUPPORTED',
            position: { from: 0, to: 22 },
            details: {
              template: 'External functions are not supported',
              values: {}
            }
          }
        ]);
      });


      [
        [ 'sqrt(-3)', "sqrt(number) expects a non-negative number, got '-3'", { number: -3 } ],
        [ 'log(0)', "log(number) expects a positive number, got '0'", { number: 0 } ],
        [ 'modulo(10, 0)', "modulo(dividend, divisor) does not accept '0' as a divisor", { divisor: 0 } ],
        [ 'replace("a", "[", "x")', 'replace(input, pattern, replacement) expects a valid pattern, got \'"["\'', { pattern: '[' } ],
        [ 'matches("a", "[")', 'matches(input, pattern) expects a valid pattern, got \'"["\'', { pattern: '[' } ],
        [ 'split("a", "[")', 'split(string, delimiter) expects a valid pattern, got \'"["\'', { delimiter: '[' } ],
        [ 'number("abc")', 'number(from) expects a numeric string, got \'"abc"\'', { from: 'abc' } ],
        [ 'string join([1, 2])', "string join(list) expects a list of strings, got '1'", { item: 1 } ],
        [ 'list replace([1, 2], "x", 9)', 'list replace expects a numeric position or a match function, got \'"x"\'', { matcher: 'x' } ],
        [ 'list replace([1, 2, 3], 0, 4)', "list replace position '0' is out of bounds", { position: 0 } ],
        [ 'list replace([1, 2, 3], -0.5, 4)', "list replace position '-0.5' is out of bounds", { position: -0.5 } ],
        [ 'list replace([1, 2, 3], 4, 4)', "list replace position '4' is out of bounds", { position: 4 } ],
        [ 'list replace([1, 2, 3], -4, 4)', "list replace position '-4' is out of bounds", { position: -4 } ],
        [ 'list replace([], 1, 4)', "list replace position '1' is out of bounds", { position: 1 } ],
        [ 'abs("x")', 'abs(n) expects a number or duration, got \'"x"\'', { n: 'x' } ],
        [ 'context([ { key: null, value: 1 } ])', 'context(entries) does not accept a null key', {} ],
        [ 'context([ { key: "a", value: 1 }, { key: "a", value: 2 } ])', 'context(entries) expects unique keys, got \'"a"\'', { key: 'a' } ],
        [ 'context put({}, 1, 1)', "context put expects a string key, got '1'", { key: 1 } ],
        [ 'date("nope")', "date('\"nope\"') is not a valid date", { from: 'nope' } ],
        [ 'date(null)', "date('null') is not a valid date", { from: null } ],
        [ 'time("nope")', "time('\"nope\"') is not a valid time", { from: 'nope' } ],
        [ 'time(null)', "time('null') is not a valid time", { from: null } ],
        [ 'duration("1Y")', "duration('\"1Y\"') is not a valid duration", { from: '1Y' } ],
        [ 'duration("P999999999M")', "duration('\"P999999999M\"') is not a valid duration", { from: 'P999999999M' } ],
        [ 'duration("P1Y2D")', "duration('\"P1Y2D\"') is not a valid duration", { from: 'P1Y2D' } ],
        [ 'date and time("2017-13-10T11:22:33")', "date and time('\"2017-13-10T11:22:33\"') is not a valid date time", { from: '2017-13-10T11:22:33' } ],
        [ 'date and time(null)', "date and time('null') is not a valid date time", { from: null } ]
      ].forEach(([ expression, message, values ]) => {

        it(`INVALID_ARGUMENTS for <${ expression }>`, function() {

          // when
          const {
            value,
            warnings
          } = evaluate(expression);

          // then
          expect(value).to.be.null;

          expect(warnings).to.have.length(1);

          expect(warnings[0]).to.include({
            type: 'INVALID_ARGUMENTS',
            message
          });

          expect(warnings[0].details.values).to.eql(values);
        });

      });

    });


    describe('should not indicate warning', function() {

      it('for out of bounds access', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('[1, 2, 3][10]');

        // then
        expect(value).to.be.null;

        expect(warnings).to.be.empty;
      });


      it('for filter expression', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('list[a=b]', {
          list: [ { a: 1, b: 1 } ]
        });

        // then
        expect(value).to.eql([ { a: 1, b: 1 } ]);

        expect(warnings).to.eql([]);
      });


      it('valid expressions', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('1 + 2');

        // then
        expect(value).to.equal(3);
        expect(warnings).to.be.empty;
      });


      it('for valid date(year, month, day)', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('date(2017, 12, 31)');

        // then
        expect(value).to.exist;
        expect(warnings).to.be.empty;
      });


      it('for valid time(hour, minute, second)', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('time(12, 0, 0)');

        // then
        expect(value).to.exist;
        expect(warnings).to.be.empty;
      });


      it('for abs(null) null propagation', function() {

        // when
        const {
          value,
          warnings
        } = evaluate('abs(null)');

        // then
        expect(value).to.be.null;
        expect(warnings).to.be.empty;
      });


      [
        'sqrt(9)',
        'log(10)',
        'modulo(10, 3)',
        'replace("abc", "b", "x")',
        'number("1000")',
        'string join(["a", "b"], "-")',
        'context put({}, "a", 1)'
      ].forEach((expression) => {

        it(`for valid <${ expression }>`, function() {

          // when
          const {
            warnings
          } = evaluate(expression);

          // then
          expect(warnings).to.be.empty;
        });

      });

    });


    it('should expose warnings in unaryTest', function() {

      // when
      const {
        value,
        warnings
      } = unaryTest('x', { '?': 5 });

      // then
      expect(value).to.eql(false);

      expect(warnings).to.eql([
        {
          message: "Variable 'x' not found",
          type: 'NO_VARIABLE_FOUND',
          position: { from: 0, to: 1 },
          details: {
            template: "Variable 'x' not found",
            values: {}
          }
        }
      ]);
    });

  });

});


// helpers ///////////////

function createExprVerifier(options) {

  const {
    args,
    it
  } = options;

  const [
    expression,
    expectedOutput,
    context,
    dialect
  ] = args;

  const name = `${expression}${context ? ` ${ inspect(context) }` : ''}`;

  it(name, function() {
    const output = evaluate(expression, context || {}, dialect).value;

    expect(output).to.eql(expectedOutput);
  });

}

function createUnaryVerifier(options) {

  const {
    args,
    it
  } = options;

  const [
    inputOrContext,
    test,
    expectedOutput,
    dialect
  ] = args;

  const context = typeof inputOrContext === 'object' && inputOrContext !== null ? inputOrContext : {
    '?': inputOrContext
  };

  const name = `${test} ${ inspect(context) }`;

  it(name, function() {

    const output = unaryTest(test, context, dialect).value;

    expect(output).to.eql(expectedOutput);
  });

}

function expr(...args) {

  return createExprVerifier({
    it,
    args
  });
}


// eslint-disable-next-line @typescript-eslint/no-unused-vars
function exprOnly(...args) {
  return createExprVerifier({
    args,
    it: it.only
  });
}


function exprSkip(...args) {
  return createExprVerifier({
    args,
    it: it.skip
  });
}


// eslint-disable-next-line @typescript-eslint/no-unused-vars
function unaryOnly(...args) {
  return createUnaryVerifier({
    args,
    it: it.only
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function unarySkip(...args) {
  return createUnaryVerifier({
    args,
    it: it.skip
  });
}

function unary(...args) {

  return createUnaryVerifier({
    args,
    it
  });
}