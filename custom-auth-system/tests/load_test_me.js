import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "10s", target: 25 },
    { duration: "20s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<250"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const ACCESS_TOKEN = __ENV.ACCESS_TOKEN;

export default function () {
  const res = http.get(`${BASE_URL}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    },
  });


  if (res.status !== 200) {
    console.log(`STATUS: ${res.status} | BODY: ${res.body}`);
  }

  check(res, {
    "status is 200": (r) => r.status === 200,
  });

  sleep(0.1);
}