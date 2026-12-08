export interface DeliveryLocation {
  id: string;
  city: string;
  state: string;
  country: string;
  isPune?: boolean;
  expressDays: number;
  standardDays: number;
  expressLabel: string;
  codAvailable: boolean;
}

export interface LocationLookupResult {
  serviceable: boolean;
  location?: DeliveryLocation;
  days: number;
  estimatedDateLabel: string;
  codAvailable: boolean;
  message: string;
}

export const SELECTABLE_INDIAN_LOCATIONS: DeliveryLocation[] = [
  {
    id: 'loc-pune-mh',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    isPune: true,
    expressDays: 1,
    standardDays: 2,
    expressLabel: 'Next-Day Priority',
    codAvailable: true
  },
  {
    id: 'loc-mumbai-mh',
    city: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    expressDays: 1,
    standardDays: 2,
    expressLabel: 'Express Air & Surface',
    codAvailable: true
  },
  {
    id: 'loc-bengaluru-ka',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    expressDays: 2,
    standardDays: 3,
    expressLabel: 'Priority Air Dispatch',
    codAvailable: true
  },
  {
    id: 'loc-delhi-dl',
    city: 'New Delhi',
    state: 'Delhi',
    country: 'India',
    expressDays: 2,
    standardDays: 4,
    expressLabel: 'Priority Air Dispatch',
    codAvailable: true
  },
  {
    id: 'loc-hyderabad-tg',
    city: 'Hyderabad',
    state: 'Telangana',
    country: 'India',
    expressDays: 2,
    standardDays: 3,
    expressLabel: 'Priority Air Dispatch',
    codAvailable: true
  },
  {
    id: 'loc-chennai-tn',
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India',
    expressDays: 2,
    standardDays: 4,
    expressLabel: 'Priority Air Dispatch',
    codAvailable: true
  },
  {
    id: 'loc-kolkata-wb',
    city: 'Kolkata',
    state: 'West Bengal',
    country: 'India',
    expressDays: 3,
    standardDays: 4,
    expressLabel: 'Insured Air Courier',
    codAvailable: true
  },
  {
    id: 'loc-ahmedabad-gj',
    city: 'Ahmedabad',
    state: 'Gujarat',
    country: 'India',
    expressDays: 2,
    standardDays: 3,
    expressLabel: 'Express Surface',
    codAvailable: true
  },
  {
    id: 'loc-jaipur-rj',
    city: 'Jaipur',
    state: 'Rajasthan',
    country: 'India',
    expressDays: 2,
    standardDays: 4,
    expressLabel: 'Priority Air Dispatch',
    codAvailable: true
  },
  {
    id: 'loc-chandigarh-ch',
    city: 'Chandigarh',
    state: 'Chandigarh',
    country: 'India',
    expressDays: 3,
    standardDays: 5,
    expressLabel: 'Insured Air Courier',
    codAvailable: true
  },
  {
    id: 'loc-kochi-kl',
    city: 'Kochi',
    state: 'Kerala',
    country: 'India',
    expressDays: 3,
    standardDays: 5,
    expressLabel: 'Insured Air Courier',
    codAvailable: true
  },
  {
    id: 'loc-lucknow-up',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    country: 'India',
    expressDays: 3,
    standardDays: 5,
    expressLabel: 'Insured Air Courier',
    codAvailable: true
  }
];

export const DEFAULT_DELIVERY_LOCATION: DeliveryLocation = SELECTABLE_INDIAN_LOCATIONS[0];

export function formatLocationLabel(loc: {
  city: string;
  state: string;
  country?: string;
}): string {
  const parts = [loc.city?.trim(), loc.state?.trim(), (loc.country || 'India').trim()].filter(Boolean);
  return parts.join(', ');
}

export function formatEstimatedDate(days: number): string {
  const safeDays = Math.max(1, Math.round(days));
  const target = new Date(Date.now() + safeDays * 86400000);
  return target.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short'
  });
}

export function findLocationByCityOrState(query: string): DeliveryLocation | undefined {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) return undefined;

  const exactCity = SELECTABLE_INDIAN_LOCATIONS.find(
    (loc) => loc.city.toLowerCase() === cleaned
  );
  if (exactCity) return exactCity;

  const byTokens = SELECTABLE_INDIAN_LOCATIONS.find((loc) => {
    const cityLower = loc.city.toLowerCase();
    const stateLower = loc.state.toLowerCase();
    return cleaned.includes(cityLower) || (stateLower.length > 2 && cleaned.includes(stateLower));
  });
  if (byTokens) return byTokens;

  // Handle common city aliases
  if (/\bdelhi\b|\bncr\b|\bgurugram\b|\bnoida\b/i.test(cleaned)) {
    return SELECTABLE_INDIAN_LOCATIONS.find((loc) => loc.id === 'loc-delhi-dl');
  }
  if (/\bbangalore\b|\bbengaluru\b/i.test(cleaned)) {
    return SELECTABLE_INDIAN_LOCATIONS.find((loc) => loc.id === 'loc-bengaluru-ka');
  }
  if (/\bbombay\b|\bthane\b|\bnavi\s*mumbai\b/i.test(cleaned)) {
    return SELECTABLE_INDIAN_LOCATIONS.find((loc) => loc.id === 'loc-mumbai-mh');
  }
  return undefined;
}

export function resolveLocationDelivery(query: string): LocationLookupResult {
  const trimmed = query.trim();
  const matched = findLocationByCityOrState(trimmed);
  if (matched) {
    return {
      serviceable: true,
      location: matched,
      days: matched.expressDays,
      estimatedDateLabel: formatEstimatedDate(matched.expressDays),
      codAvailable: matched.codAvailable,
      message: `Express insured delivery available to ${formatLocationLabel(matched)}.`
    };
  }

  // Fallback for valid 6-digit Indian PIN codes
  const pincodeMatch = trimmed.match(/^\d{6}$/);
  if (pincodeMatch) {
    const pin = pincodeMatch[0];
    const firstDigit = pin[0];
    const mapped =
      firstDigit === '4'
        ? SELECTABLE_INDIAN_LOCATIONS[0]
        : firstDigit === '1'
        ? SELECTABLE_INDIAN_LOCATIONS[3]
        : firstDigit === '5'
        ? SELECTABLE_INDIAN_LOCATIONS[2]
        : firstDigit === '6'
        ? SELECTABLE_INDIAN_LOCATIONS[5]
        : firstDigit === '7'
        ? SELECTABLE_INDIAN_LOCATIONS[6]
        : SELECTABLE_INDIAN_LOCATIONS[7];
    return {
      serviceable: true,
      location: mapped,
      days: mapped.expressDays + 1,
      estimatedDateLabel: formatEstimatedDate(mapped.expressDays + 1),
      codAvailable: true,
      message: `PIN ${pin} is serviceable via ${mapped.city} hub.`
    };
  }

  if (!trimmed) {
    return {
      serviceable: true,
      location: DEFAULT_DELIVERY_LOCATION,
      days: DEFAULT_DELIVERY_LOCATION.expressDays,
      estimatedDateLabel: formatEstimatedDate(DEFAULT_DELIVERY_LOCATION.expressDays),
      codAvailable: true,
      message: 'Default dispatch from Pune, Maharashtra, India.'
    };
  }

  return {
    serviceable: false,
    days: 4,
    estimatedDateLabel: formatEstimatedDate(4),
    codAvailable: false,
    message: `Could not match "${trimmed}". Try Pune, Mumbai, Bengaluru, New Delhi, Hyderabad, Chennai, Kolkata, or a 6-digit Indian PIN code.`
  };
}
