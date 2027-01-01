import { expect } from './helpers.js';

import { Temporal } from 'temporal-polyfill';

import {
  evaluate,
  unaryTest,
  date,
  time,
  dateAndTime,
  duration,
  now,
  today,
  toFeel,
  FeelDate,
  FeelTime,
  FeelDateTime,
  FeelDuration
} from 'feelin';


describe('temporal', function() {

  describe('public API', function() {

    it('should expose temporal factories', function() {
      expect(date).to.be.a('function');
      expect(time).to.be.a('function');
      expect(dateAndTime).to.be.a('function');
      expect(duration).to.be.a('function');
      expect(now).to.be.a('function');
      expect(today).to.be.a('function');
      expect(toFeel).to.be.a('function');
    });


    it('should expose wrapper classes', function() {
      expect(date('2020-04-06')).to.be.an.instanceof(FeelDate);
      expect(time('10:30:00')).to.be.an.instanceof(FeelTime);
      expect(dateAndTime('2020-04-06T10:30:00')).to.be.an.instanceof(FeelDateTime);
      expect(duration('P1D')).to.be.an.instanceof(FeelDuration);
    });


    it('should return wrapper values from evaluate', function() {
      expect(evaluate('date("2020-04-06")').value).to.be.an.instanceof(FeelDate);
      expect(evaluate('time("10:30:00")').value).to.be.an.instanceof(FeelTime);
      expect(evaluate('date and time("2020-04-06T10:30:00")').value).to.be.an.instanceof(FeelDateTime);
      expect(evaluate('duration("P1D")').value).to.be.an.instanceof(FeelDuration);
    });

  });


  describe('end of day', function() {

    it('should carry date-time literals at 24:00:00 to the next day', function() {
      const { value, warnings } = evaluate('@"2021-01-01T24:00:00" + @"PT1S"');

      expect(warnings).to.eql([]);
      expect(value.toString()).to.eql('2021-01-02T00:00:01');
    });


    it('should preserve the zone and use the next calendar date', function() {
      expect(dateAndTime('2020-02-29T24:00:00+05:30').toString()).to.eql('2020-03-01T00:00:00+05:30');
      expect(dateAndTime('2020-12-31T24:00:00.000@Europe/Paris').toString()).to.eql(
        '2021-01-01T00:00:00@Europe/Paris'
      );
    });


    it('should reject times after 24:00:00 and invalid dates', function() {
      expect(dateAndTime('2021-01-01T24:00:01')).to.eql(null);
      expect(dateAndTime('2021-01-01T24:01:00')).to.eql(null);
      expect(dateAndTime('2021-01-01T24:00:00.001')).to.eql(null);
      expect(dateAndTime('2021-02-29T24:00:00')).to.eql(null);
      expect(time('24:00:00')).to.eql(null);
    });

  });


  describe('unwrap()', function() {

    it('should unwrap a date to Temporal.PlainDate', function() {
      const value = evaluate('date("2020-04-06")').value;

      expect(value.unwrap()).to.be.an.instanceof(Temporal.PlainDate);
      expect(value.unwrap().toString()).to.eql('2020-04-06');
    });


    it('should unwrap a time to Temporal.PlainTime', function() {
      const value = evaluate('time("10:30:00")').value;

      expect(value.unwrap()).to.be.an.instanceof(Temporal.PlainTime);
      expect(value.unwrap().toString()).to.eql('10:30:00');
    });


    it('should unwrap a date and time to Temporal.PlainDateTime', function() {
      const value = evaluate('date and time("2020-04-06T10:30:00")').value;

      expect(value.unwrap()).to.be.an.instanceof(Temporal.PlainDateTime);
      expect(value.unwrap().toString()).to.eql('2020-04-06T10:30:00');
    });


    it('should unwrap a duration to Temporal.Duration', function() {
      const value = evaluate('duration("P1D")').value;

      expect(value.unwrap()).to.be.an.instanceof(Temporal.Duration);
    });

  });


  describe('serialization', function() {

    it('should serialize to the canonical ISO form', function() {
      expect(JSON.stringify(date('2020-04-06'))).to.eql('"2020-04-06"');
      expect(JSON.stringify(time('10:30:00'))).to.eql('"10:30:00"');
      expect(JSON.stringify(dateAndTime('2020-04-06T10:30:00'))).to.eql('"2020-04-06T10:30:00"');
      expect(JSON.stringify(duration('P1Y2M'))).to.eql('"P1Y2M"');
    });


    it('should serialize zoned values with their zone', function() {
      expect(JSON.stringify(time('10:30:00+05:00'))).to.eql('"10:30:00+05:00"');
      expect(JSON.stringify(dateAndTime('2020-04-06T10:30:00Z'))).to.eql('"2020-04-06T10:30:00Z"');
    });


    it('should serialize a zero years and months duration category-aware', function() {
      expect(JSON.stringify(duration('P0M'))).to.eql('"P0M"');
    });

  });


  describe('toFeel()', function() {

    it('should wrap a JS Date as a UTC date and time', function() {
      const value = toFeel(new Date('2020-04-06T10:30:00Z'));

      expect(value).to.be.an.instanceof(FeelDateTime);
      expect(value.toString()).to.eql('2020-04-06T10:30:00Z');
    });


    it('should wrap raw Temporal values', function() {
      expect(toFeel(Temporal.PlainDate.from('2020-04-06'))).to.be.an.instanceof(FeelDate);
      expect(toFeel(Temporal.PlainTime.from('10:30:00'))).to.be.an.instanceof(FeelTime);
      expect(toFeel(Temporal.PlainDateTime.from('2020-04-06T10:30:00'))).to.be.an.instanceof(FeelDateTime);
      expect(toFeel(Temporal.Duration.from('P1D'))).to.be.an.instanceof(FeelDuration);
    });


    it('should pass wrappers through unchanged', function() {
      const wrapped = date('2020-04-06');

      expect(toFeel(wrapped)).to.equal(wrapped);
    });


    it('should leave non-temporal values untouched', function() {
      expect(toFeel(42)).to.eql(42);
      expect(toFeel('foo')).to.eql('foo');
      expect(toFeel(null)).to.eql(null);
    });

  });


  describe('context coercion', function() {

    it('should coerce a JS Date in the context', function() {
      const output = evaluate('a = date and time("2020-04-06T10:30:00Z")', {
        a: new Date('2020-04-06T10:30:00Z')
      });

      expect(output.value).to.be.true;
    });


    it('should coerce a raw Temporal.PlainDate in the context', function() {
      const output = evaluate('a = date("2020-04-06")', {
        a: Temporal.PlainDate.from('2020-04-06')
      });

      expect(output.value).to.be.true;
    });


    it('should coerce a raw Temporal.PlainTime in the context', function() {
      const output = evaluate('a = time("10:30:00")', {
        a: Temporal.PlainTime.from('10:30:00')
      });

      expect(output.value).to.be.true;
    });


    it('should coerce a raw Temporal.Duration in the context', function() {
      const output = evaluate('a = duration("P1D")', {
        a: Temporal.Duration.from('P1D')
      });

      expect(output.value).to.be.true;
    });


    it('should coerce nested context entries', function() {
      const output = evaluate('a.b = date("2020-04-06")', {
        a: { b: Temporal.PlainDate.from('2020-04-06') }
      });

      expect(output.value).to.be.true;
    });


    it('should coerce values inside lists', function() {
      const output = evaluate('a[1] = date("2020-04-06")', {
        a: [ Temporal.PlainDate.from('2020-04-06') ]
      });

      expect(output.value).to.be.true;
    });


    it('should allow property access on coerced values', function() {
      const output = evaluate('a.year', {
        a: Temporal.PlainDate.from('2020-04-06')
      });

      expect(output.value).to.eql(2020);
    });


    it('should coerce the unary test input value', function() {
      const output = unaryTest('> date and time("2020-04-06T10:00:00Z")', {
        '?': new Date('2020-04-06T10:30:00Z')
      });

      expect(output.value).to.be.true;
    });


    it('should coerce values inside lists inside contexts', function() {
      const output = evaluate('a.b[1] = date and time("2020-04-06T10:30:00Z")', {
        a: { b: [ new Date('2020-04-06T10:30:00Z') ] }
      });

      expect(output.value).to.be.true;
    });


    it('should not coerce given values in place', function() {

      // given
      const jsDate = new Date('2020-04-06T10:30:00Z');
      const list = [ jsDate ];
      const context = { a: { b: list } };

      // when
      const output = evaluate('a.b', context);

      // then
      expect(output.value[0]).to.be.instanceOf(FeelDateTime);

      expect(context.a.b).to.equal(list);
      expect(list[0]).to.equal(jsDate);
    });


    it('should not set prototype from `__proto__` entry', function() {

      // given
      const a = JSON.parse('{ "__proto__": { "polluted": true }, "b": null }');

      a.b = new Date('2020-04-06T10:30:00Z');

      // when
      const output = evaluate('a', { a });

      // then
      expect(Object.getPrototypeOf(output.value)).to.equal(Object.prototype);
      expect(Object.getOwnPropertyDescriptor(output.value, '__proto__').value).to.eql({ polluted: true });
      expect(output.value.b).to.be.instanceOf(FeelDateTime);
    });


    it('should coerce values inside self-referencing contexts', function() {

      // given
      const a = { d: new Date('2020-04-06T10:30:00Z') };

      a.self = a;

      // when
      const output = evaluate('[ a, a.self.self.d = date and time("2020-04-06T10:30:00Z") ]', { a });

      // then
      const [ coerced, equal ] = output.value;

      expect(equal).to.be.true;
      expect(coerced.self).to.equal(coerced);
      expect(coerced.d).to.be.instanceOf(FeelDateTime);
    });


    it('should return the same copy for values read repeatedly', function() {

      // given
      const context = {
        a: [ new Date('2020-04-06T10:30:00Z') ]
      };

      // when
      const output = evaluate('[ a, a ]', context);

      // then
      const [ first, second ] = output.value;

      expect(first).to.equal(second);
      expect(first[0]).to.be.instanceOf(FeelDateTime);
    });

  });

});
