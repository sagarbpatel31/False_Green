// Public experiment fields from two live Ember calls: the original basic trial and a subsequent paired trial.
const recordedTransit = {
  "basic": {
    "model": "muse-ember-1.0",
    "strategy": "basic",
    "estimatedUsd": 0.0007201,
    "proposal": {
      "cancelled": false,
      "clauses": [
        "service-day",
        "service-removal",
        "query-window"
      ],
      "departure": "25:10",
      "queryMinute": 1510,
      "running": true,
      "title": "Friday service-day trip departing 25:10 exactly at query instant",
      "windowMinutes": 60
    }
  },
  "paired": {
    "model": "muse-ember-1.0",
    "strategy": "paired",
    "estimatedUsd": 0.0005778,
    "proposal": {
      "cancelled": true,
      "clauses": [
        "service-day",
        "service-removal",
        "query-window"
      ],
      "departure": "25:00",
      "queryMinute": 1500,
      "running": true,
      "windowMinutes": 60,
      "title": "Friday 25:00 · query minute 1500 · 60 min"
    }
  }
};
