import {
  parser,
  trackVariables
} from 'lezer-feel';

import { Tree } from '@lezer/common';

import { runCheck } from './check.js';


export type ParseContext = Record<string, unknown>;

export function parseExpression(expression: string, context: ParseContext = {}, dialect: string | undefined): Tree {
  return parse('Expression', expression, context, dialect);
}

export function parseUnaryTests(expression: string, context: ParseContext = {}, dialect: string | undefined): Tree {
  return parse('UnaryTests', expression, context, dialect);
}

function parse(top: string, expression: string, context: ParseContext, dialect: string | undefined): Tree {
  const partialParse = parser.configure({
    top,
    contextTracker: trackVariables(context),
    dialect
  }).startParse(expression);

  let tree: Tree | null;

  while (!(tree = partialParse.advance())) {
    runCheck();
  }

  return tree;
}
