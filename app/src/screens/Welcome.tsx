/**
 * Onboarding (spec §13, PLAN §5 F9): three live-themed screens, no tab bar.
 *  1. What it is: Plate I in a drawn arch, the wordmark lock-up, "A film
 *     journal, printed for one." (the marker on *one*), Begin ———›
 *  2. Choose your edition: four live mini-phones; one tap re-themes everything.
 *  3. Start: Plate VIII, "Log your first film ———›", import from Letterboxd
 *     (a CSV export from another diary), or just look around.
 * The step lives in `?step=` so the browser's Back walks the steps. A Skip
 * link is always visible. Every way out sets meta `onboarding.done`.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { EditionPhones } from '../features/onboarding/EditionPhones'
import { DrawnArch } from '../features/onboarding/DrawnArch'
import { completeOnboarding, finishTarget, parseStep, STEP_COUNT, type FinishChoice, type Step } from '../features/onboarding/logic'
import '../features/onboarding/onboarding.css'
import { ChapterMark, LeaderRing, Marker } from '../ui/bits'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { LineArrow } from '../ui/LineArrow'
import { Plate } from '../ui/Plate'

export function Welcome() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const step = parseStep(params.get('step'))
  const from = (location.state as { from?: unknown } | null)?.from
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the new step's heading (not on first load: nothing to announce yet).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
    window.scrollTo({ top: 0 })
  }, [step])

  useEffect(() => {
    const prev = document.title
    document.title = 'Welcome · Intertitle'
    return () => {
      document.title = prev
    }
  }, [])

  const go = (n: Step) => setParams(n === 1 ? {} : { step: String(n) }, { state: location.state })
  const finish = async (choice: FinishChoice) => {
    await completeOnboarding()
    navigate(finishTarget(choice, from), { replace: true })
  }

  return (
    <div className="ob bg-bg text-ink">
      <div className="ob-bar">
        <div>
          {step > 1 && (
            <button type="button" className="ob-back" onClick={() => go((step - 1) as Step)} aria-label="Back">
              <LineArrow length={40} back />
            </button>
          )}
        </div>
        <div className="ob-bar-r">
          <span className="ob-count">
            <LeaderRing digit={step} label={`Step ${step} of ${STEP_COUNT}`} />
            <span className="type-label text-ink-2" aria-hidden="true">
              {step} / {STEP_COUNT}
            </span>
          </span>
          <button type="button" className="btn-quiet ob-skip" onClick={() => void finish('skip')}>
            Skip
          </button>
        </div>
      </div>

      <main id="main" key={step} className={`ob-step screen-in${step === 2 ? ' is-wide' : ''}`}>
        {step === 1 && <WhatItIs headingRef={headingRef} onBegin={() => go(2)} />}
        {step === 2 && <ChooseEdition headingRef={headingRef} onNext={() => go(3)} />}
        {step === 3 && <Start headingRef={headingRef} onFinish={finish} />}
      </main>
    </div>
  )
}

type HeadingRef = RefObject<HTMLHeadingElement | null>

/** Step 1 (spec §13.1). The one marker on this screen sits on *one* (no tab bar here). */
function WhatItIs({ headingRef, onBegin }: { headingRef: HeadingRef; onBegin: () => void }) {
  return (
    <DrawnArch>
      <div className="ob-rise d1">
        <Plate index={0} width={240} />
      </div>
      <div className="ob-lockup ob-rise d2">
        <h1 ref={headingRef} tabIndex={-1} className="type-wordmark text-ink">
          Intertitle
        </h1>
        <ChapterMark centered />
        <p className="type-label text-ink-2">A film journal</p>
      </div>
      <p className="ob-quote type-quote text-ink ob-rise d3">
        A film journal, printed for <Marker>one</Marker>.
      </p>
      <div className="ob-cta ob-rise d3">
        <Button variant="cta" onClick={onBegin}>
          Begin
        </Button>
      </div>
    </DrawnArch>
  )
}

/** Step 2 (spec §13.2, §11.1). */
function ChooseEdition({ headingRef, onNext }: { headingRef: HeadingRef; onNext: () => void }) {
  const id = useId()
  return (
    <>
      <div className="ob-head">
        <h1 ref={headingRef} id={id} tabIndex={-1} className="type-headline text-ink">
          Choose your edition
        </h1>
        <ChapterMark centered />
        <p className="ob-sub type-body text-ink-2">Four printings of the same journal. Tap one to see your app in it.</p>
      </div>
      <EditionPhones labelledBy={id} />
      <div className="ob-foot">
        <Button variant="cta" onClick={onNext}>
          Continue
        </Button>
        <p className="type-caption text-muted">Change it any time in Settings · Make it yours.</p>
      </div>
    </>
  )
}

/** Step 3 (spec §13.3, PLAN F9): log a first film, bring your history, or look around. */
function Start({ headingRef, onFinish }: { headingRef: HeadingRef; onFinish: (c: FinishChoice) => Promise<void> }) {
  return (
    <>
      <Plate index={7} width={240} />
      <div className="ob-start">
        <h1 ref={headingRef} tabIndex={-1} className="type-headline text-ink">
          Start the archive
        </h1>
        <ChapterMark centered />
        <div className="mt-5">
          <Button variant="cta" onClick={() => void onFinish('log')}>
            Log your first film
          </Button>
        </div>
      </div>
      <Section label="Bring your history">
        <p className="type-body text-ink-2">
          A CSV export from another diary imports as it is. Letterboxd’s export brings your diary, ratings, reviews and watchlist.
        </p>
        <Button variant="secondary" icon={<Icon name="upload" size={20} />} onClick={() => void onFinish('import')}>
          Import from Letterboxd
        </Button>
      </Section>
      <Button variant="quiet" className="ob-look" onClick={() => void onFinish('look')}>
        Look around first
      </Button>
    </>
  )
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="ob-import" aria-labelledby={id}>
      <h2 id={id} className="type-label text-ink-2">
        {label}
      </h2>
      {children}
    </section>
  )
}
