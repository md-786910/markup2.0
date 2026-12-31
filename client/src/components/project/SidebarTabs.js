import { usePlan } from '../../hooks/usePlan';

const TABS = [
  { id: 'pins', label: 'Feedback' },
  { id: 'activity', label: 'Activity', limit: 'hasActivityLogs' },
  { id: 'versions', label: 'Versions', limit: 'hasVersionHistory' },
];

// Feedback / Activity / Versions switcher. Tabs the plan doesn't include
// are hidden.
export default function SidebarTabs({ active, onChange, count }) {
  const { has } = usePlan();
  return (
    <div className="kc-tabs shrink-0" role="tablist">
      {TABS.filter((tab) => !tab.limit || has(tab.limit)).map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`kc-tab ${selected ? 'on' : ''}`}
          >
            {tab.label}
            {tab.id === 'pins' && typeof count === 'number' && (
              <span className="ct">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
