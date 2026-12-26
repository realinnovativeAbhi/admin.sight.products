import { useCallback, useEffect, useMemo, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, "");

async function api(path, options = {}) {
  const response = await fetch(new URL(path.replace(/^\/+/, ""), `${API_BASE_URL}/`), {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function formatDate(value) {
  if (!value) return "Not checked";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [loginError, setLoginError] = useState("");
  const [setupError, setSetupError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event, action) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setLoginError("");
    setSetupError("");
    setSubmitting(true);
    const form = new FormData(formElement);

    try {
      await action(form);
      await onAuthenticated();
      formElement.reset();
    } catch (error) {
      if (mode === "login") setLoginError(error.message);
      else setSetupError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-card">
        <div className="brand-mark" aria-hidden="true">V</div>
        <p className="eyebrow">VIGORVISION · OPERATIONS</p>
        <h1>Company administration</h1>
        <p className="muted">
          Manage inference capacity and support customer accounts.
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Administrator access">
          <button
            className={mode === "login" ? "auth-tab active" : "auth-tab"}
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => setMode("login")}
          >
            Sign in
          </button>
          <button
            className={mode === "setup" ? "auth-tab active" : "auth-tab"}
            type="button"
            role="tab"
            aria-selected={mode === "setup"}
            onClick={() => setMode("setup")}
          >
            First-time setup
          </button>
        </div>

        {mode === "login" ? (
          <form
            className="form-stack"
            onSubmit={(event) =>
              submit(event, (form) =>
                api("/api/auth/login", {
                  method: "POST",
                  body: JSON.stringify({
                    email: form.get("email"),
                    password: form.get("password"),
                    device_type: "admin_dashboard",
                  }),
                })
              )
            }
          >
            <label>
              Administrator email
              <input name="email" type="email" required autoComplete="username" />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </label>
            {loginError && <p className="alert error" role="alert">{loginError}</p>}
            <button className="button primary full" type="submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>
        ) : (
          <>
            <p className="setup-note">
              Use the configured bootstrap email and one-time setup key supplied by
              the deployment operator.
            </p>
            <form
              className="form-stack"
              onSubmit={(event) =>
                submit(event, (form) =>
                  api("/api/auth/signup", {
                    method: "POST",
                    body: JSON.stringify({
                      email: form.get("email"),
                      password: form.get("password"),
                      name: "Company Administrator",
                      device_type: "admin_dashboard",
                      admin_setup_key: form.get("setup_key"),
                    }),
                  })
                )
              }
            >
              <label>
                Bootstrap email
                <input name="email" type="email" required autoComplete="username" />
              </label>
              <label>
                Create password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Administrator setup key
                <input
                  name="setup_key"
                  type="password"
                  required
                  minLength={32}
                  autoComplete="off"
                />
              </label>
              {setupError && <p className="alert error" role="alert">{setupError}</p>}
              <button className="button primary full" type="submit" disabled={submitting}>
                {submitting ? "Creating account…" : "Create administrator"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

function Metric({ label, value, detail, tone = "blue" }) {
  return (
    <article className={`metric-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function StatusBadge({ value }) {
  const status = String(value || "unknown").toLowerCase();
  const tone =
    status === "healthy" || status === "active" || status === "online"
      ? "good"
      : status === "unhealthy" || status === "expired" || status === "offline"
        ? "bad"
        : "neutral";
  return <span className={`status-badge ${tone}`}>{value || "Unknown"}</span>;
}

function Dashboard({ user, onSignOut }) {
  const [containers, setContainers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [classAliases, setClassAliases] = useState([]);
  const [containerDrafts, setContainerDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [adminError, setAdminError] = useState("");
  const [containerError, setContainerError] = useState("");
  const [serviceError, setServiceError] = useState("");
  const [serviceSubmitting, setServiceSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [containerSubmitting, setContainerSubmitting] = useState(false);
  const [notificationState, setNotificationState] = useState({});
  const [signingOut, setSigningOut] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");

  const refresh = useCallback(async () => {
    setAdminError("");
    try {
      const [containerData, customerData, serviceData, aliasData] = await Promise.all([
        api("/api/admin/cloud-containers"),
        api("/api/admin/customers"),
        api("/api/admin/services"),
        api("/api/admin/class-aliases"),
      ]);
      setContainers(containerData.containers);
      setCustomers(customerData.customers);
      setServices(serviceData.services);
      setClassAliases(aliasData.aliases || []);
      setContainerDrafts((current) => Object.fromEntries(containerData.containers.map((item) => [
        item.id,
        current[item.id]?.dirty
          ? current[item.id]
          : {
              supported_classes: item.supported_classes || [],
              enabled: item.enabled,
              dirty: false,
            },
      ])));
    } catch (error) {
      setAdminError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = window.setInterval(refresh, 300);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const healthyContainers = containers.filter(
    (item) => item.health_status === "healthy"
  ).length;
  const assignedCameras = containers.reduce(
    (total, item) => total + Number(item.assigned_cameras || 0),
    0
  );
  const totalCapacity = containers.reduce(
    (total, item) => total + Number(item.camera_capacity || 0),
    0
  );
  const sectionTitles = {
    overview: "Overview",
    capacity: "Cloud capacity",
    services: "Services & pricing",
    customers: "Customers",
  };
  const sectionDescriptions = {
    overview: "Infrastructure, customer status, and cloud capacity.",
    capacity: "Register inference containers and manage their capabilities.",
    services: "Manage detection services and per-camera monthly pricing.",
    customers: "Review customer status and send support messages.",
  };
  const visibleCustomers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      [
        customer.name,
        customer.email,
        customer.phone,
        customer.company_name,
        customer.mac_address,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [customers, query]);
  const availableInferenceClasses = useMemo(
    () => [...new Set(
      services
        .map((service) => service.inference_class)
        .filter(Boolean)
        .map((inferenceClass) => String(inferenceClass).trim().toLowerCase())
    )].sort(),
    [services]
  );

  async function addContainer(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setContainerError("");
    setContainerSubmitting(true);
    const form = new FormData(formElement);
    try {
      await api("/api/admin/cloud-containers", {
        method: "POST",
        body: JSON.stringify({
          container_id: form.get("container_id"),
          name: form.get("name"),
          base_url: form.get("base_url"),
          camera_capacity: Number(form.get("camera_capacity")),
          supported_classes: form.getAll("supported_classes"),
        }),
      });
        formElement.reset();
      await refresh();
    } catch (error) {
      setContainerError(error.message);
    } finally {
      setContainerSubmitting(false);
    }
  }

  async function saveContainer(item) {
    const draft = containerDrafts[item.id] || {};
    setContainerError("");
    try {
      await api(`/api/admin/cloud-containers/${encodeURIComponent(item.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          name: item.name,
          base_url: item.base_url,
          camera_capacity: Number(item.camera_capacity),
          supported_classes: draft.supported_classes || [],
          enabled: draft.enabled ?? item.enabled,
        }),
      });
      setContainerDrafts((current) => ({
        ...current,
        [item.id]: { ...current[item.id], dirty: false },
      }));
      await refresh();
    } catch (error) {
      setContainerError(error.message);
    }
  }

  async function addService(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setServiceError("");
    setServiceSubmitting(true);
    try {
      await api("/api/admin/services", {
        method: "POST",
        body: JSON.stringify({
          service_id: form.get("service_id"),
          display_name: form.get("display_name"),
          inference_class: form.get("inference_class"),
          monthly_price_inr: form.get("monthly_price_inr"),
          enabled_for_new: form.get("enabled_for_new") === "on",
        }),
      });
      formElement.reset();
      await refresh();
    } catch (error) {
      setServiceError(error.message);
    } finally {
      setServiceSubmitting(false);
    }
  }

  async function saveService(event, service) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setServiceError("");
    try {
      await api(`/api/admin/services/${encodeURIComponent(service.service_id)}`, {
        method: "PUT",
        body: JSON.stringify({
          display_name: form.get("display_name"),
          monthly_price_inr: form.get("monthly_price_inr"),
          enabled_for_new: form.get("enabled_for_new") === "on",
        }),
      });
      await refresh();
    } catch (error) {
      setServiceError(error.message);
    }
  }

  async function saveAlias(alias, canonicalClass, enabled) {
    setServiceError("");
    try {
      await api(`/api/admin/class-aliases/${encodeURIComponent(alias.alias)}`, {
        method: "PUT",
        body: JSON.stringify({
          canonical_class: canonicalClass,
          enabled,
        }),
      });
      await refresh();
    } catch (error) {
      setServiceError(error.message);
    }
  }

  async function sendNotification(customer, draft) {
    const message = draft.trim();
    if (!message) {
      setNotificationState((current) => ({
        ...current,
        [customer.id]: {
          ...current[customer.id],
          error: "Enter a message before sending.",
        },
      }));
      return;
    }
    setNotificationState((current) => ({
      ...current,
      [customer.id]: {
        ...current[customer.id],
        sending: true,
        error: "",
        success: "",
      },
    }));
    try {
      await api(`/api/admin/customers/${encodeURIComponent(customer.id)}/notify`, {
        method: "POST",
        body: JSON.stringify({ message }),
      });
      setNotificationState((current) => ({
        ...current,
        [customer.id]: { draft: "", success: "Sent" },
      }));
    } catch (error) {
      setNotificationState((current) => ({
        ...current,
        [customer.id]: {
          ...current[customer.id],
          sending: false,
          error: error.message,
        },
      }));
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await api("/api/admin/logout", { method: "POST" });
      await onSignOut();
    } catch (error) {
      setAdminError(error.message);
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="VigorVision Admin home">
          <span className="brand-mark small">V</span>
          <span>VigorVision <small>ADMIN CONSOLE</small></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Admin sections">
          {[
            ["overview", "◈", "Overview"],
            ["capacity", "▤", "Cloud capacity"],
            ["services", "₹", "Services & pricing"],
            ["customers", "◎", "Customers"],
          ].map(([section, icon, label]) => (
            <button
              className={`nav-item ${activeSection === section ? "active" : ""}`}
              type="button"
              key={section}
              aria-current={activeSection === section ? "page" : undefined}
              onClick={() => setActiveSection(section)}
            >
              <span>{icon}</span> {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-avatar">{(user.name || user.email || "A").slice(0, 1).toUpperCase()}</div>
          <div className="user-details">
            <strong>{user.name || "Administrator"}</strong>
            <span>{user.email}</span>
          </div>
          <button
            className="icon-button"
            type="button"
            title="Sign out"
            aria-label="Sign out"
            onClick={signOut}
            disabled={signingOut}
          >
            ↗
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <p className="eyebrow">OPERATIONS</p>
            <h1>{sectionTitles[activeSection]}</h1>
            <p className="muted">{sectionDescriptions[activeSection]}</p>
          </div>
          <div className="header-actions">
            <span className="live-indicator"><i /> Live · refreshes every 30s</span>
            <button className="button secondary" type="button" onClick={refresh} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <button className="button secondary signout-mobile" type="button" onClick={signOut}>
              Sign out
            </button>
          </div>
        </header>

        {adminError && <p className="alert error" role="alert">{adminError}</p>}

        {activeSection === "overview" && (
          <section className="metrics-grid" id="overview" aria-label="Platform summary">
            <Metric label="Customer accounts" value={customers.length} detail="Registered customers" />
            <Metric
              label="Healthy containers"
              value={`${healthyContainers} / ${containers.length}`}
              detail="Ready for assignments"
              tone="green"
            />
            <Metric
              label="Camera capacity"
              value={`${assignedCameras} / ${totalCapacity}`}
              detail="Assigned / available capacity"
              tone="violet"
            />
          </section>
        )}

        {activeSection === "capacity" && <section className="content-grid" id="capacity">
          <article className="panel register-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">INFRASTRUCTURE</p>
                <h2>Register inference container</h2>
              </div>
              <span className="panel-icon">＋</span>
            </div>
            <p className="panel-description">
              Add a cloud inference instance to the available allocation pool.
            </p>
            <form className="form-stack" onSubmit={addContainer}>
              <label>
                Container ID
                <span className="field-hint">UUID must match CLOUD_CONTAINER_ID on the host.</span>
                <input
                  name="container_id"
                  required
                  maxLength={36}
                  pattern="[0-9a-fA-F-]{36}"
                  placeholder="00000000-0000-4000-8000-000000000000"
                />
              </label>
              <label>
                Display name
                <input name="name" required maxLength={255} placeholder="Inference node · region" />
              </label>
              <label>
                Cloud base URL
                <input
                  name="base_url"
                  type="url"
                  required
                  placeholder="https://cloud-1.example.com"
                />
              </label>
              <label>
                Maximum camera capacity
                <input
                  name="camera_capacity"
                  type="number"
                  min="1"
                  max="10000"
                  required
                  placeholder="e.g. 120"
                />
              </label>
              <fieldset className="inference-class-picker">
                <legend>Available inference classes</legend>
                {availableInferenceClasses.length ? availableInferenceClasses.map((inferenceClass) => (
                  <label key={inferenceClass} className="inline-checkbox">
                    <input
                      name="supported_classes"
                      type="checkbox"
                      value={inferenceClass}
                    />
                    {inferenceClass}
                  </label>
                )) : (
                  <p className="panel-description">Add a service first to list its inference class.</p>
                )}
              </fieldset>
              {containerError && <p className="alert error" role="alert">{containerError}</p>}
              <button className="button primary" type="submit" disabled={containerSubmitting}>
                {containerSubmitting ? "Registering…" : "Register container"}
              </button>
            </form>
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">FLEET</p>
                <h2>Cloud capacity</h2>
              </div>
              <span className="counter">{containers.length} nodes</span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Container</th>
                    <th>Status</th>
                    <th>Camera capacity</th>
                    <th>Capabilities</th>
                    <th>Last health check</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && containers.length === 0 ? (
                    <tr><td className="empty-cell" colSpan="5">No cloud containers registered.</td></tr>
                  ) : containers.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <span className="table-subtext">{item.base_url}</span>
                      </td>
                      <td><StatusBadge value={item.health_status} /></td>
                      <td>{Number(item.assigned_cameras || 0)} / {item.camera_capacity}</td>
                      <td>
                        <label className="field-hint">Enabled</label>
                        <input
                          type="checkbox"
                          checked={containerDrafts[item.id]?.enabled ?? item.enabled}
                          onChange={(event) => setContainerDrafts((current) => ({
                            ...current,
                            [item.id]: {
                              ...current[item.id],
                              enabled: event.target.checked,
                              dirty: true,
                            },
                          }))}
                        />
                        <label className="field-hint">Enabled inference classes</label>
                        <select
                          multiple
                          size="4"
                          value={containerDrafts[item.id]?.supported_classes || []}
                          onChange={(event) => setContainerDrafts((current) => ({
                            ...current,
                            [item.id]: {
                              ...current[item.id],
                              supported_classes: Array.from(
                                event.target.selectedOptions,
                                (option) => option.value
                              ),
                              dirty: true,
                            },
                          }))}
                        >
                          {(item.reported_classes || []).map((inferenceClass) => (
                            <option key={inferenceClass} value={inferenceClass}>{inferenceClass}</option>
                          ))}
                        </select>
                        <span className="table-subtext">
                          Runtime reports: {(item.reported_classes || []).join(", ") || "none"}
                        </span>
                        <button className="button secondary compact" type="button" onClick={() => saveContainer(item)}>
                          Save
                        </button>
                      </td>
                      <td>{formatDate(item.last_health_check)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </section>}

        {activeSection === "services" && <section className="content-grid" id="services">
          <article className="panel register-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">CATALOG</p>
                <h2>Add detection service</h2>
              </div>
            </div>
            <p className="panel-description">
              New services remain unavailable for purchase until an enabled inference container reports the matching inference class.
            </p>
            <form className="form-stack" onSubmit={addService}>
              <label>Service ID<input name="service_id" required pattern="[a-z][a-z0-9_]{0,99}" /></label>
              <label>Display name<input name="display_name" required maxLength="150" /></label>
              <label>Inference class<input name="inference_class" required pattern="[a-z][a-z0-9_]{0,99}" /></label>
              <label>INR per camera per month<input name="monthly_price_inr" type="number" min="1" step="0.01" required /></label>
              <label className="inline-checkbox"><input name="enabled_for_new" type="checkbox" defaultChecked /> Available for new subscriptions</label>
              {serviceError && <p className="alert error" role="alert">{serviceError}</p>}
              <button className="button primary" type="submit" disabled={serviceSubmitting}>
                {serviceSubmitting ? "Adding…" : "Add service"}
              </button>
            </form>
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">PRICING</p>
                <h2>Service catalog</h2>
              </div>
              <span className="counter">{services.length} services</span>
            </div>
            {serviceError && <p className="alert error" role="alert">{serviceError}</p>}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Service</th><th>Monthly price / camera</th><th>Sale</th><th>Runtime</th><th /></tr>
                </thead>
                <tbody>
                  {services.map((service) => (
                    <tr key={service.service_id}>
                      <td>
                        <strong>{service.display_name}</strong>
                        <span className="table-subtext">{service.service_id} → {service.inference_class}</span>
                      </td>
                      <td colSpan="4">
                        <form className="service-edit" onSubmit={(event) => saveService(event, service)}>
                          <input
                            name="display_name"
                            aria-label={`${service.service_id} display name`}
                            defaultValue={service.display_name}
                            required
                            maxLength="150"
                          />
                          <input
                            name="monthly_price_inr"
                            aria-label={`${service.service_id} monthly INR price`}
                            type="number"
                            min="1"
                            step="0.01"
                            defaultValue={Number(service.monthly_price_inr).toFixed(2)}
                            required
                          />
                          <label className="inline-checkbox">
                            <input name="enabled_for_new" type="checkbox" defaultChecked={service.enabled_for_new} />
                            {service.enabled_for_new ? "Listed" : "Retired"}
                          </label>
                          <StatusBadge value={service.available_for_new ? "ready" : "unavailable"} />
                          <button className="button secondary compact" type="submit">Save</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="panel-description">
              Edits affect future plan changes only. Existing subscription and checkout price snapshots are retained; retired services remain available to current subscribers.
            </p>
          </article>
          <article className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">CLASS MAPPING</p>
                <h2>Aliases & canonical classes</h2>
              </div>
              <span className="counter">{classAliases.length} aliases</span>
            </div>
            <p className="panel-description">
              Aliases are normalized to one canonical runtime/verifier class. Changes apply to future requests and cloud mapping refreshes.
            </p>
            <div className="alias-list">
              {classAliases.map((item) => (
                <form
                  className="alias-edit"
                  key={item.alias}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    saveAlias(
                      item,
                      form.get("canonical_class"),
                      form.get("enabled") === "on"
                    );
                  }}
                >
                  <strong>{item.alias}</strong>
                  <input
                    name="canonical_class"
                    defaultValue={item.canonical_class}
                    required
                    pattern="[a-z][a-z0-9_]{0,99}"
                  />
                  <label className="inline-checkbox">
                    <input name="enabled" type="checkbox" defaultChecked={item.enabled !== false} />
                    Enabled
                  </label>
                  <button className="button secondary compact" type="submit">Save</button>
                </form>
              ))}
            </div>
          </article>
        </section>}

        {activeSection === "customers" && <section className="panel customer-panel" id="customers">
          <div className="panel-heading customer-heading">
            <div>
              <p className="eyebrow">CUSTOMER SUCCESS</p>
              <h2>Customers</h2>
              <p className="panel-description">Account, device, and subscription status.</p>
            </div>
            <label className="search-field">
              <span className="sr-only">Search customers</span>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email, phone, MAC…"
              />
            </label>
          </div>
          <div className="table-scroll">
            <table className="customer-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Device</th>
                  <th>Subscription</th>
                  <th>Send support message</th>
                </tr>
              </thead>
              <tbody>
                {!loading && visibleCustomers.length === 0 ? (
                  <tr>
                    <td className="empty-cell" colSpan="5">
                      {customers.length ? "No customers match your search." : "No customer accounts yet."}
                    </td>
                  </tr>
                ) : visibleCustomers.map((customer) => {
                  const notification = notificationState[customer.id] || {};
                  return (
                    <tr key={customer.id}>
                      <td>
                        <strong>{customer.name || "Unnamed customer"}</strong>
                        <span className="table-subtext">{customer.email}</span>
                      </td>
                      <td>
                        {customer.phone || "—"}
                        {customer.company_name && <span className="table-subtext">{customer.company_name}</span>}
                      </td>
                      <td>
                        <StatusBadge value={customer.device_status} />
                        <span className="table-subtext">{customer.device_name || customer.mac_address || "No device"}</span>
                        {customer.mac_address && customer.device_name && (
                          <span className="table-subtext">{customer.mac_address}</span>
                        )}
                        {customer.last_seen_at && (
                          <span className="table-subtext">Seen {formatDate(customer.last_seen_at)}</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge value={customer.subscription_status} />
                        {customer.expires_at && (
                          <span className="table-subtext">Until {formatDate(customer.expires_at)}</span>
                        )}
                      </td>
                      <td>
                        <div className="message-control">
                          <input
                            aria-label={`Support message for ${customer.email}`}
                            maxLength={2000}
                            placeholder="Write a dashboard notification"
                            onChange={(event) => {
                              const value = event.target.value;
                              setNotificationState((current) => ({
                                ...current,
                                [customer.id]: { ...current[customer.id], draft: value, error: "", success: "" },
                              }));
                            }}
                            value={notification.draft || ""}
                          />
                          <button
                            className="button secondary compact"
                            type="button"
                            disabled={notification.sending}
                            onClick={() => sendNotification(customer, notification.draft || "")}
                          >
                            {notification.sending ? "…" : "Send"}
                          </button>
                        </div>
                        {notification.error && <span className="inline-feedback error-text">{notification.error}</span>}
                        {notification.success && <span className="inline-feedback success-text">{notification.success}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>}
        <footer className="page-footer">VigorVision Company Administration</footer>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");

  const checkSession = useCallback(async () => {
    const session = await api("/api/admin/session");
    setUser(session.user);
  }, []);

  useEffect(() => {
    let active = true;
    api("/api/admin/session")
      .then((session) => {
        if (active) setUser(session.user);
      })
      .catch((error) => {
        if (active && error.status !== 401 && error.status !== 403) {
          setSessionError(error.message);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  async function handleAuthenticated() {
    setSessionError("");
    await checkSession();
  }

  async function handleSignOut() {
    setUser(null);
    setSessionError("");
  }

  if (checkingSession) {
    return <main className="loading-screen"><span className="spinner" />Checking administrator session…</main>;
  }

  if (!user) {
    return (
      <>
        {sessionError && <p className="session-alert alert error" role="alert">{sessionError}</p>}
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  return <Dashboard user={user} onSignOut={handleSignOut} />;
}
