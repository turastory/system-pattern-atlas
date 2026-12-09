/**
 * Setter names of Resilience4j's CommonCircuitBreakerConfigurationProperties.InstanceProperties,
 * which Spring Boot binds `resilience4j.circuitbreaker.instances.<name>.*` keys to.
 * Source: https://github.com/resilience4j/resilience4j/blob/v2.4.0/resilience4j-framework-common/src/main/java/io/github/resilience4j/common/circuitbreaker/configuration/CommonCircuitBreakerConfigurationProperties.java
 * (read 2026-12-10)
 */
export const CIRCUIT_BREAKER_INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "allowHealthIndicatorToFail",
  "automaticTransitionFromOpenToHalfOpenEnabled",
  "baseConfig",
  "enableExponentialBackoff",
  "enableRandomizedWait",
  "eventConsumerBufferSize",
  "exponentialBackoffMultiplier",
  "exponentialMaxWaitDurationInOpenState",
  "failureRateThreshold",
  "ignoreClassBindingExceptions",
  "ignoreExceptionPredicate",
  "ignoreExceptions",
  "initialState",
  "maxWaitDurationInHalfOpenState",
  "minimumNumberOfCalls",
  "permittedNumberOfCallsInHalfOpenState",
  "randomizedWaitFactor",
  "recordExceptions",
  "recordFailurePredicate",
  "recordResultPredicate",
  "registerHealthIndicator",
  "slidingWindowSize",
  "slidingWindowType",
  "slowCallDurationThreshold",
  "slowCallRateThreshold",
  "transitionToStateAfterWaitDuration",
  "waitDurationInOpenState",
  "writableStackTraceEnabled",
]);
