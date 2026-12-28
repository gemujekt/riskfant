/**
 * tests/helpers/ai-act-answers.mjs
 *
 * Answers the question tree of the EU AI Act module through its runtime, so that a test works on
 * the state the application stores. Questions missing in `map` take the neutral default.
 */
import assert from 'node:assert/strict';
import {
  getModernAiActCurrentQuestion,
  nextModernAiActQuestion,
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  selectModernAiActOption,
  toggleModernAiActOption,
} from '../../src/core/eu-ai-act-runtime.js';
import { resetState } from '../../src/core/state.js';

const DEFAULTS = {
  A0: 'yes',
  E1: 'provider',
  E1A: ['aiSystem'],
  E2A: ['ownOrganisation'],
  E3: ['placedTogether'],
  HR2R: 'potentialSafetyComponent',
  HR7: 'yes',
  HR8: 'yes',
  HR3: 'requiredHealthSafety',
  HR5: ['yes'],
  R2A: 'no',
  R4A: 'no',
  R4B: 'notObvious',
  R4C: 'exceptionDoesNotApply',
};
const SCOPE = {
  provider: ['placeOnMarketAI'],
  deployer: ['establishedInEU'],
  importer: ['importerInEU'],
  distributor: ['distributorPlaceOnMarket'],
  productManufacturer: ['productManufacturerPlacesOnMarket'],
};

/**
 * @param {object} map question id -> answer; multiple choice as an array
 * @returns {object} completed runtime state
 */
export function classify(map) {
  resetState('aiact');
  resetState('fria');
  restartModernAiActRuntime();
  const answers = { ...DEFAULTS, S1: SCOPE[map.E1 ?? DEFAULTS.E1], ...map };
  for (let guard = 0; guard < 60 && getModernAiActCurrentQuestion(); guard += 1) {
    const { id, type } = getModernAiActCurrentQuestion();
    const answer = answers[id] ?? ['none'];
    if (type === 'multi') answer.forEach((value) => toggleModernAiActOption(value));
    else selectModernAiActOption(answer);
    nextModernAiActQuestion();
    assert.notEqual(getModernAiActCurrentQuestion()?.id, id, `${id} takes ${answer}`);
  }
  return readModernEuAiActRuntimeState({ includeEmpty: true });
}
