export async function fetchSystemHealth() {
  try {
    const response = await fetch('/api/v1/system/health', {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      return {
        ok: false,
        data: null,
        error: payload?.message || `Backend responded with HTTP ${response.status}`,
      };
    }
    return {
      ok: true,
      data: payload.data,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : 'Unable to reach Spring Boot backend',
    };
  }
}
