import {
  compileExpression,
  compileUnaryTests,
  evaluate,
  unaryTest,
  type EvaluationOptions
} from '..';

import { expect } from 'chai';


describe('types', function() {

  describe('evaluate', function() {

    it('should evaluate', function() {

      // when
      const { value, warnings } = evaluate('hello', {
        hello: 'HELLO'
      });

      // then
      expect(value).to.eql('HELLO');
      expect(warnings).to.eql([]);
    });


    it('should evaluate with check', function() {

      // given
      const options: EvaluationOptions = { check() {} };

      // when
      const { value } = evaluate('1 + 1', {}, undefined, options);

      // then
      expect(value).to.eql(2);
    });

  });


  describe('unaryTest', function() {

    it('should test', function() {

      // when
      const { value, warnings } = unaryTest('[10, 20]', {
        '?': 5
      });

      // then
      expect(value).to.be.false;
      expect(warnings).to.be.an('array');
    });


    it('should test with check', function() {

      // when
      const { value } = unaryTest('1', { '?': 1 }, undefined, { check() {} });

      // then
      expect(value).to.be.true;
    });

  });


  describe('compile', function() {

    it('should compile expression', function() {

      // when
      const { value } = compileExpression('a + 1').evaluate({ a: 1 });

      // then
      expect(value).to.eql(2);
    });


    it('should compile unary tests', function() {

      // when
      const { value } = compileUnaryTests('> 1').unaryTest({ '?': 2 });

      // then
      expect(value).to.be.true;
    });

  });

});
