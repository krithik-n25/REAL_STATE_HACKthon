import { ArrowRight } from 'lucide-react';
import '../styles/phase5b.css';

const STEPS = [
  'Explore', 'Book a FREE site visit', 'Visit verified by OTP', 'Satisfied? Say yes',
  'Book with ₹51,000 refundable token', 'Allotment letter', 'Agreement for Sale',
  'Choose payment plan', 'Stage payments', 'Possession letter',
];

// The whole home-buying journey. The backend decides current (1-10) and nextStep (CONTRACT 10.6).
export default function JourneySteps({ current, nextStep }) {
  return (
    <section className="card receipts-card" aria-label="Your home-buying journey">
      <p className="journey-next"><ArrowRight size={18} /> <span><strong>Step {current} of {STEPS.length}:</strong> {nextStep}</span></p>
      <ol className="steps journey">
        {STEPS.map((name, i) => {
          const isDone = i + 1 < current || current === STEPS.length;
          const isCurrent = !isDone && i + 1 === current;
          return (
            <li key={name} className={isDone ? 'is-done' : isCurrent ? 'is-current' : ''} aria-current={isCurrent ? 'step' : undefined}>
              <span className="steps-dot" aria-hidden="true">{isDone ? '✓' : i + 1}</span>
              <div>{name}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
