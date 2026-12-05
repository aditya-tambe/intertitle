/**
 * /welcome: first run. Bare (no chrome). Layout sends a new reader here until meta onboarding.done is set.
 * The five cards live in features/onboarding/Onboarding.tsx.
 */
import { Onboarding } from '../features/onboarding/Onboarding'

export function Welcome() {
  return <Onboarding />
}
