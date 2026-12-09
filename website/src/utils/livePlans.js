import { useEffect, useState } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

// One shared /api/plans request per page load (plans + trial length)
let plansRequest;
export const fetchPlans = () =>
  (plansRequest ||= fetch(`${API_URL}/api/plans`)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null));

// Raw /api/plans answer ({ plans, trialDays, ... }), null until it arrives or if it fails
export function usePlansData() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    fetchPlans().then((d) => {
      if (alive && d?.plans) setData(d);
    });
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

// Trial length set in admin (Plans → Trial length); 30 until the API answers
export function useTrialDays() {
  const [days, setDays] = useState(30);
  useEffect(() => {
    let alive = true;
    fetchPlans().then((data) => {
      if (alive && data?.trialDays > 0) setDays(data.trialDays);
    });
    return () => {
      alive = false;
    };
  }, []);
  return days;
}

// Copy that says "30-day", shown with the live trial length
export function TrialText({ text }) {
  const days = useTrialDays();
  return typeof text === 'string' ? text.replace(/\b30-day\b/g, `${days}-day`) : text;
}
