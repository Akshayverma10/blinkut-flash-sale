
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const failedStatus = new Counter('failed_status_codes');
const rateLimitErrors = new Counter('rate_limit_errors');
const serverErrors = new Counter('server_errors');

export const options = {
  stages: [
    { duration: '10s', target: 10 },
    { duration: '20s', target: 25 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const response = http.get(
    `${BASE_URL}/api/catalog/stores/S001/products`
  );

  if (response.status !== 200) {
    failedStatus.add(1);
  }

  if (response.status === 429) {
    rateLimitErrors.add(1);
  }

  if (response.status >= 500) {
    serverErrors.add(1);
  }

  check(response, {
    'Catalog status is 200': (r) => r.status === 200,
    'Response contains products': (r) =>
      r.body.includes('Smartphone'),
  });

  sleep(1);
}
