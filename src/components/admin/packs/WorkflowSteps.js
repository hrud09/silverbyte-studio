import styles from './packs.module.css';

const STATE = { done: 'Done', now: 'Next', todo: 'To do', unknown: 'Not recorded', problem: 'Needs attention' };

/** Where a pack is, from brief to published. Worked out on the Mac from the pack's own files. */
export default function WorkflowSteps({ steps }) {
  if (!steps.length) return null;
  return (
    <ol className={styles.flow} aria-label="Workflow">
      {steps.map((s) => (
        <li key={s.key} className={styles[`flow_${s.state}`]} aria-current={s.state === 'now' ? 'step' : undefined}>
          <span className={styles.flowTop}><b>{s.label}</b><em>{STATE[s.state]}</em></span>
          <small title={s.detail}>{s.detail}</small>
        </li>
      ))}
    </ol>
  );
}
