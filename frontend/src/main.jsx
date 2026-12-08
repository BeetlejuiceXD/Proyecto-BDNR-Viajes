import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { realApi } from './api.js';
import {
  demoDestination, demoDestinations, demoHotelNames, demoLab,
  demoOverview, demoProfile, demoUsers, recommendations,
} from './demo.js';
import './styles.css';

const labels = { ciudad: 'Ciudad', playa: 'Playa', montana: 'Montaña', naturaleza: 'Naturaleza' };
const tabs = [
  { id: 'explore', title: 'Explorar', number: '01' },
  { id: 'personal', title: 'Para ti', number: '02' },
  { id: 'history', title: 'Historial', number: '03' },
  { id: 'lab', title: 'Laboratorio', number: '04' },
];
const labQueries = [
  { id: 'top_destinations', title: 'Destinos con más reservas', engine: 'MongoDB', note: 'Reservaciones confirmadas por temporada' },
  { id: 'top_hotels', title: 'Hoteles mejor valorados', engine: 'MongoDB', note: 'Calificación según rango de precio' },
  { id: 'revenue', title: 'Ingresos por destino', engine: 'MongoDB', note: 'Suma de reservaciones confirmadas' },
  { id: 'hotel_rates', title: 'Tarifas de hotel', engine: 'Cassandra', note: 'Tarifas registradas por fecha y habitación' },
];
const labColumns = {
  top_destinations: [['destination_name', 'Destino'], ['sales', 'Reservas'], ['average_price', 'Precio promedio']],
  top_hotels: [['hotel_name', 'Hotel'], ['rating', 'Calificación'], ['price_range', 'Rango'], ['price', 'Precio']],
  revenue: [['destination_name', 'Destino'], ['total_revenue', 'Ingresos'], ['reservations', 'Reservas']],
  hotel_rates: [['date', 'Fecha'], ['room_type', 'Habitación'], ['price', 'Tarifa']],
};
const initialFilters = { season: 'summer', price_range: 'medium', year: '2026', hotel_name: demoHotelNames[0] || '' };
const pesos = value => `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Number(value || 0))} u.m.`;
const date = value => String(value || '').slice(0, 10);
const category = place => labels[place?.category?.category_name] || place?.category?.category_name || 'Destino';
const region = place => place?.pais?.region?.name || '';

function Arrow({ diagonal = false }) { return <span aria-hidden="true">{diagonal ? '↗' : '→'}</span>; }
function Badge({ children, tone = '' }) { return <span className={`badge ${tone}`}>{children}</span>; }
function Engine({ children }) { return <span className={`engine engine-${String(children).toLowerCase()}`}>{children}</span>; }
function Empty({ title, detail }) { return <div className="empty"><span className="empty-orbit" aria-hidden="true">◎</span><h3>{title}</h3><p>{detail}</p></div>; }

function App() {
  const [mode, setMode] = useState('demo');
  const [tab, setTab] = useState('explore');
  const [destinations, setDestinations] = useState(demoDestinations);
  const [overview, setOverview] = useState(demoOverview());
  const [users, setUsers] = useState(demoUsers);
  const [selectedUser, setSelectedUser] = useState('U002');
  const [profile, setProfile] = useState(demoProfile('U002'));
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [destination, setDestination] = useState(null);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todas');
  const [selectedRegion, setSelectedRegion] = useState('todas');
  const [labQuery, setLabQuery] = useState('top_destinations');
  const [filters, setFilters] = useState(initialFilters);
  const [labResult, setLabResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let active = true;
    if (mode === 'demo') {
      setDestinations(demoDestinations);
      setOverview(demoOverview());
      setUsers(demoUsers);
      setProfile(demoProfile(selectedUser));
      setDestination(selectedDestination ? demoDestination(selectedDestination) : null);
      setLabResult(null);
      setHealth(null);
      setBusy(false);
      setError('');
      return;
    }
    setBusy(true);
    setError('');
    setDestinations([]);
    setOverview(null);
    setUsers([]);
    setProfile(null);
    setDestination(null);
    setLabResult(null);
    setHealth(null);
    Promise.all([realApi.destinations(), realApi.overview(), realApi.users(), realApi.health()])
      .then(([places, metrics, people, state]) => {
        if (!active) return;
        setDestinations(places);
        setOverview(metrics);
        setUsers(people);
        setHealth(state);
      })
      .catch(exc => { if (active) setError(`No fue posible cargar el modo Real. ${exc.message}`); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [mode]);

  useEffect(() => {
    let active = true;
    if (mode === 'demo') { setProfile(demoProfile(selectedUser)); return; }
    setProfile(null);
    realApi.profile(selectedUser)
      .then(value => { if (active) setProfile(value); })
      .catch(exc => { if (active) setError(`No fue posible consultar el perfil. ${exc.message}`); });
    return () => { active = false; };
  }, [mode, selectedUser]);

  useEffect(() => {
    let active = true;
    if (!selectedDestination) { setDestination(null); return; }
    if (mode === 'demo') { setDestination(demoDestination(selectedDestination)); return; }
    setDestination(null);
    realApi.destination(selectedDestination)
      .then(value => { if (active) setDestination(value); })
      .catch(exc => { if (active) setError(`No fue posible consultar el destino. ${exc.message}`); });
    return () => { active = false; };
  }, [mode, selectedDestination]);

  const filtered = useMemo(() => destinations.filter(place => {
    const text = `${place.destination_name} ${place.location} ${place.pais?.name || ''}`.toLocaleLowerCase('es');
    return text.includes(query.toLocaleLowerCase('es')) &&
      (selectedCategory === 'todas' || place.category?.category_name === selectedCategory) &&
      (selectedRegion === 'todas' || region(place) === selectedRegion);
  }), [destinations, query, selectedCategory, selectedRegion]);
  const regions = useMemo(() => [...new Set(destinations.map(region).filter(Boolean))], [destinations]);
  const featured = useMemo(() => {
    const ids = ['D006', 'D002', 'D003', 'D004', 'D005'];
    return ids.map(id => destinations.find(place => place.destination_id === id)).filter(Boolean);
  }, [destinations]);
  const suggestions = useMemo(() => recommendations(profile), [profile]);
  const currentLab = labQueries.find(item => item.id === labQuery);
  const sourceLoading = mode === 'real' && busy && destinations.length === 0;

  const navigate = next => {
    setTab(next);
    setSelectedDestination(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openDestination = id => {
    setSelectedDestination(id);
    setTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const runLab = async () => {
    setError('');
    if (mode === 'demo') { setLabResult(demoLab(labQuery, filters)); return; }
    setBusy(true);
    try { setLabResult(await realApi.lab(labQuery, filters)); }
    catch (exc) { setError(`La consulta no terminó. ${exc.message}`); }
    finally { setBusy(false); }
  };
  const chooseLab = id => {
    setLabQuery(id);
    setLabResult(null);
  };

  return <div className="app">
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('explore')} aria-label="Atlas, ir al inicio">
        <span className="brand-symbol" aria-hidden="true">✳</span><span><strong>atlas</strong><small>viajes · bdnr</small></span>
      </button>
      <p className="side-label">EL RECORRIDO</p>
      <nav aria-label="Secciones principales" className="side-nav">
        {tabs.map(item => <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => navigate(item.id)} aria-current={tab === item.id ? 'page' : undefined}>
          <span className="nav-number">{item.number}</span><span>{item.title}</span><Arrow />
        </button>)}
      </nav>
      <div className="side-bottom"><div className="side-diagram"><span>UNA HISTORIA, TRES FORMAS DE LEERLA</span><div><i>MongoDB</i><i>Cassandra</i><i>Dgraph</i></div><p>Catálogos, historial y relaciones conectados por una interfaz.</p></div><span>Proyecto académico · ITESO</span></div>
    </aside>

    <div className="main-shell">
      <header className="topbar">
        <button className="mobile-brand" onClick={() => navigate('explore')}>✳ atlas <span>/ viajes</span></button>
        <span className="breadcrumb">Laboratorio de datos <span>/</span> <strong>{selectedDestination ? 'Destino' : tabs.find(item => item.id === tab)?.title}</strong></span>
        <div className="top-actions"><span className={`mode-description ${mode === 'real' ? 'live' : ''}`}><i />{mode === 'demo' ? 'Datos de ejemplo · CSV 2026' : 'Bases de datos locales'}</span><div className="mode-switch" role="group" aria-label="Fuente de datos"><button onClick={() => setMode('demo')} aria-pressed={mode === 'demo'} className={mode === 'demo' ? 'selected' : ''}>Demo</button><button onClick={() => setMode('real')} aria-pressed={mode === 'real'} className={mode === 'real' ? 'selected' : ''}>Real</button></div></div>
      </header>

      {error && <div className="error-banner" role="alert"><strong>Conexión pendiente</strong><span>{error}</span><button onClick={() => { setError(''); setMode('demo'); }}>Volver a Demo</button></div>}
      {mode === 'real' && health && <div className="health-strip" role="status">Estado local: {Object.entries(health).map(([name, ok]) => <span key={name} className={ok ? 'ok' : 'down'}><i />{name}</span>)}</div>}

      {tab === 'explore' && !selectedDestination && <main>
        <section className="hero">
          <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> UN ATLAS HECHO DE DATOS</div><h1>El viaje comienza con una <em>conexión.</em></h1><p>Explora destinos, descubre lo que prefieren otros viajeros y sigue cada dato hasta la base que le da sentido.</p><button className="primary-button" onClick={() => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' })}>Explorar destinos <Arrow diagonal /></button><div className="hero-stat"><strong>03</strong><span>bases de datos<br />una experiencia</span></div></div>
          <div className="hero-map" aria-label="Ilustración cartográfica abstracta"><span className="map-coordinate top">21°09′ N &nbsp; 86°50′ O</span><div className="map-grid" /><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="map-land land-one" /><div className="map-land land-two" /><span className="map-pin pin-a"><b />Cancún</span><span className="map-pin pin-b"><b />París</span><span className="map-pin pin-c"><b />Tokio</span><div className="map-card"><span>DESTINO DESTACADO</span><strong>Cancún, México</strong><small>Playa · América del Norte</small></div><span className="map-coordinate bottom">ATLAS / BDNR / 2026</span></div>
        </section>
        <section className="overview-band" aria-label="Resumen del conjunto de datos"><div><span>Destinos</span><strong>{destinations.length}</strong><small>en {new Set(destinations.map(place => place.pais?.name).filter(Boolean)).size} países de ejemplo</small></div><div><span>Reservaciones</span><strong>{overview?.reservations ?? '—'}</strong><small>{overview?.confirmed ?? '—'} confirmadas</small></div><div><span>Paquetes</span><strong>{overview?.packages ?? '—'}</strong><small>registrados en MongoDB</small></div><div className="band-note"><span>EL MODELO</span><p>Cada motor responde preguntas distintas sobre el mismo recorrido.</p><Arrow diagonal /></div></section>
        <section className="feature-section"><div className="section-heading"><div><span className="section-index">01 / SELECCIÓN</span><h2>Un lugar para empezar</h2><p>Destinos de muestra del conjunto original.</p></div><button className="text-link" onClick={() => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' })}>Ver los {destinations.length} destinos <Arrow diagonal /></button></div><div className="feature-grid">{featured.map((place, index) => <button className={`feature-card feature-${index}`} key={place.destination_id} onClick={() => openDestination(place.destination_id)}><div className="feature-art"><span className="art-sun" /><span className="art-hill" /><span className="art-hill secondary" /></div><div className="feature-content"><span>{String(index + 1).padStart(2, '0')} / {category(place)}</span><strong>{place.destination_name}</strong><small>{place.pais?.name} <Arrow diagonal /></small></div></button>)}</div></section>
        <section id="catalogo" className="catalog-section"><div className="section-heading"><div><span className="section-index">02 / EXPLORAR</span><h2>El mapa completo</h2><p>Filtra por lugar, tipo de viaje o región.</p></div><Engine>Dgraph</Engine></div><div className="filters"><label className="search-box"><span aria-hidden="true">⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar un destino o país" aria-label="Buscar un destino o país" /></label><label><span>Tipo</span><select value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}><option value="todas">Todos</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label><span>Región</span><select value={selectedRegion} onChange={event => setSelectedRegion(event.target.value)}><option value="todas">Todas</option>{regions.map(value => <option key={value} value={value}>{value}</option>)}</select></label></div><div className="result-line">{filtered.length} destinos encontrados <span>{mode === 'demo' ? 'Datos de ejemplo · 2026' : 'Bases locales · 2026'}</span></div>{sourceLoading && <div className="loading">Consultando destinos…</div>}<div className="destination-grid">{filtered.slice(0, 36).map(place => <button className="destination-card" key={place.destination_id} onClick={() => openDestination(place.destination_id)}><span className="destination-number">{place.destination_id}</span><div><strong>{place.destination_name}</strong><small>{place.location}, {place.pais?.name}</small></div><span className="destination-category">{category(place)}</span><Arrow diagonal /></button>)}</div>{filtered.length > 36 && <p className="more-note">Mostrando 36 destinos. Usa los filtros para encontrar uno en particular.</p>}{!sourceLoading && filtered.length === 0 && <Empty title="No encontramos ese destino" detail="Prueba otro nombre o cambia los filtros." />}</section>
      </main>}

      {tab === 'explore' && selectedDestination && <main className="detail-page"><button className="back-link" onClick={() => setSelectedDestination(null)}>← Volver a destinos</button>{!destination ? <div className="loading">Consultando destino…</div> : <><div className="detail-hero"><div><span className="section-index">DESTINO / {destination.place.destination_id}</span><h1>{destination.place.destination_name}</h1><p>{destination.place.location}, {destination.place.pais?.name} · {region(destination.place)}</p><div className="detail-tags"><Badge>{category(destination.place)}</Badge><Badge>{destination.place.visits || 0} viajeros en el grafo</Badge></div></div><div className="detail-compass" aria-hidden="true">✳<span>N</span></div></div><div className="source-note">Esta vista reúne documentos de <Engine>MongoDB</Engine>, consultas de <Engine>Cassandra</Engine> y relaciones de <Engine>Dgraph</Engine>.</div><div className="detail-columns"><section className="panel"><div className="panel-head"><div><span className="section-index">01 / MONGODB</span><h2>Paquetes y estancia</h2></div><Engine>MongoDB</Engine></div>{destination.packages.length ? destination.packages.map(item => <div className="list-row" key={item.package_id}><div><strong>{item.hotel_name}</strong><small>{item.airline_name} · temporada {item.season}</small></div><b>{pesos(item.final_price)}</b></div>) : <Empty title="Sin paquetes" detail="No hay paquetes registrados para este destino." />}{destination.hotels.map(item => <div className="hotel-note" key={item.hotel_id}>★ {item.rating} · {item.hotel_name} · {item.price_range}</div>)}</section><section className="panel"><div className="panel-head"><div><span className="section-index">02 / CASSANDRA</span><h2>Actividades</h2></div><Engine>Cassandra</Engine></div>{destination.activities.length ? destination.activities.map((item, index) => <div className="list-row" key={`${item.activity_name}-${index}`}><div><strong>{item.activity_name}</strong><small>{labels[item.category] || item.category}</small></div><b>{pesos(item.price)}</b></div>) : <Empty title="Sin actividades" detail="No hay actividades registradas para este destino." />}<p className="panel-foot">Disponibilidad de ejemplo: {destination.availability.map(item => `${item.hotel_name} (${item.available_rooms} habitaciones)`).join(', ') || 'sin registro'}. Periodo fijo de 2026.</p></section></div><section className="panel flight-panel"><div className="panel-head"><div><span className="section-index">03 / MONGODB</span><h2>Vuelos registrados</h2></div><Engine>MongoDB</Engine></div>{destination.flights.length ? destination.flights.map(item => <div className="flight-row" key={item.id_flight}><span>{item.id_flight}</span><strong>{item.airline}</strong><span>{item.origin} → {destination.place.destination_name}</span><span>{date(item.departure_date)}</span><b>{pesos(item.price)}</b></div>) : <Empty title="Sin vuelos" detail="No hay vuelos registrados para este destino." />}</section></>}</main>}

      {tab === 'personal' && <main className="content-page"><div className="page-heading"><span className="section-index">02 / RELACIONES</span><h1>Viajar también es seguir pistas.</h1><p>El grafo conecta amigos, destinos visitados y actividades. Elige un viajero de ejemplo para ver las relaciones.</p></div><div className="profile-picker"><label htmlFor="user-picker">Viajero de ejemplo</label><select id="user-picker" value={selectedUser} onChange={event => setSelectedUser(event.target.value)}>{users.map(user => <option key={user.user_id} value={user.user_id}>{user.user_name} · {user.user_id}</option>)}</select><Engine>Dgraph</Engine></div>{!profile ? <div className="loading">Consultando relaciones…</div> : <><div className="profile-summary"><div><span>PERFIL SELECCIONADO</span><h2>{profile.traveler.user_name}</h2><p>{profile.traveler.destino?.length || 0} destinos visitados · {profile.traveler.amigo?.length || 0} amistades registradas</p></div><div className="network-art" aria-hidden="true"><i /><i /><i /><i /></div></div><div className="section-heading compact"><div><span className="section-index">RECOMENDACIÓN SOCIAL</span><h2>Destinos de sus amigos</h2><p>Lugares que sus amigos visitaron y que aún no aparecen en su historial.</p></div></div><div className="recommendation-grid">{suggestions.map(({ place, friends }) => <button key={place.destination_id} className="recommendation" onClick={() => openDestination(place.destination_id)}><span>{category(place)} · {place.pais?.name || ''}</span><strong>{place.destination_name}</strong><small>Visitado por {friends.join(', ')}</small><Arrow diagonal /></button>)}</div>{suggestions.length === 0 && <Empty title="Sin nuevas recomendaciones" detail="Este perfil no tiene destinos nuevos entre las visitas de sus amigos." />}<div className="detail-columns personal-bottom"><section className="panel"><div className="panel-head"><div><span className="section-index">GRAFO / DGRAPH</span><h2>Conexiones</h2></div><Engine>Dgraph</Engine></div>{(profile.traveler.amigo || []).slice(0, 8).map(friend => <div className="list-row" key={friend.user_id}><div><strong>{friend.user_name}</strong><small>{friend.destino?.length || 0} destinos · {friend.hizo_actividad?.length || 0} actividades</small></div><span className="friend-dot">↗</span></div>)}</section><section className="panel"><div className="panel-head"><div><span className="section-index">GRAFO / DGRAPH</span><h2>Actividades de amigos</h2></div><Engine>Dgraph</Engine></div>{[...new Map((profile.traveler.amigo || []).flatMap(friend => (friend.hizo_actividad || []).map(activity => [activity.activity_id, activity]))).values()].slice(0, 8).map(item => <div className="list-row" key={item.activity_id}><div><strong>{item.activity_name}</strong><small>{item.activity_id}</small></div><b>{pesos(item.price)}</b></div>)}</section></div></>}</main>}

      {tab === 'history' && <main className="content-page"><div className="page-heading"><span className="section-index">03 / TIEMPO</span><h1>La memoria del viaje.</h1><p>Cassandra organiza reservas y búsquedas para recuperar el historial de un viajero con rapidez.</p></div><div className="profile-picker"><label htmlFor="history-user">Viajero de ejemplo</label><select id="history-user" value={selectedUser} onChange={event => setSelectedUser(event.target.value)}>{users.map(user => <option key={user.user_id} value={user.user_id}>{user.user_name} · {user.user_id}</option>)}</select><Engine>Cassandra</Engine></div>{!profile ? <div className="loading">Consultando historial…</div> : <div className="detail-columns history-columns"><section className="panel"><div className="panel-head"><div><span className="section-index">PARTICIÓN / USUARIO + ESTADO</span><h2>Reservaciones</h2></div><Engine>Cassandra</Engine></div>{profile.reservations.length ? profile.reservations.map(item => <div className="timeline-row" key={item.reservation_id}><span className="timeline-date">{date(item.reservation_time)}</span><div><strong>{item.destination_name}</strong><small>{item.hotel_name} · {item.reservation_id}</small></div><Badge tone={`status-${item.status}`}>{item.status}</Badge></div>) : <Empty title="Sin reservaciones" detail="Este viajero no tiene reservaciones en los datos de ejemplo." />}</section><section className="panel"><div className="panel-head"><div><span className="section-index">PARTICIÓN / USUARIO</span><h2>Búsquedas</h2></div><Engine>Cassandra</Engine></div>{profile.searches.length ? profile.searches.map((item, index) => <div className="timeline-row" key={`${item.search_time}-${index}`}><span className="timeline-date">{date(item.search_time)}</span><div><strong>{item.destination_name}</strong><small>Desde {item.departure_city} · {item.travelers_count} viajeros</small></div></div>) : <Empty title="Sin búsquedas" detail="Este viajero no tiene búsquedas registradas." />}</section></div>}<p className="history-note">Los estados y fechas corresponden al conjunto académico de 2026. Esta interfaz no crea ni modifica reservaciones.</p></main>}

      {tab === 'lab' && <main className="content-page"><div className="page-heading"><span className="section-index">04 / CONSULTAS</span><h1>Abre la caja de herramientas.</h1><p>Ejecuta cuatro consultas del proyecto y observa el resultado junto al motor responsable.</p></div><div className="lab-layout"><div className="query-menu" role="group" aria-label="Consultas disponibles">{labQueries.map(item => <button key={item.id} className={labQuery === item.id ? 'selected' : ''} onClick={() => chooseLab(item.id)}><span>{item.engine}</span><strong>{item.title}</strong><small>{item.note}</small><Arrow /></button>)}</div><div className="panel lab-panel"><div className="panel-head"><div><span className="section-index">CONSULTA SELECCIONADA</span><h2>{currentLab.title}</h2><p>{currentLab.note}</p></div><Engine>{currentLab.engine}</Engine></div><div className="lab-controls">{labQuery === 'top_destinations' && <label>Temporada<select value={filters.season} onChange={event => setFilters({ ...filters, season: event.target.value })}>{['spring', 'summer', 'fall', 'winter'].map(value => <option key={value} value={value}>{value}</option>)}</select></label>}{labQuery === 'top_hotels' && <label>Presupuesto<select value={filters.price_range} onChange={event => setFilters({ ...filters, price_range: event.target.value })}>{['low', 'medium', 'high', 'luxury'].map(value => <option key={value} value={value}>{value}</option>)}</select></label>}{labQuery === 'revenue' && <label>Año<select value={filters.year} onChange={event => setFilters({ ...filters, year: event.target.value })}><option value="2026">2026</option></select></label>}{labQuery === 'hotel_rates' && <label>Hotel<select value={filters.hotel_name} onChange={event => setFilters({ ...filters, hotel_name: event.target.value })}>{demoHotelNames.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}<button className="primary-button" disabled={busy} onClick={runLab}>{busy ? 'Consultando…' : 'Ejecutar consulta'} <Arrow diagonal /></button></div><div className="lab-results"><div className="results-heading"><strong>Resultado</strong><span>{labResult?.query === labQuery ? `${labResult.rows.length} filas` : 'Ejecuta la consulta'}</span></div>{labResult?.query === labQuery ? labResult.rows.length ? <div className="result-table-wrap"><table><thead><tr>{labColumns[labQuery].map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead><tbody>{labResult.rows.slice(0, 20).map((row, index) => <tr key={index}>{labColumns[labQuery].map(([key]) => <td key={key}>{typeof row[key] === 'number' && (key.includes('price') || key.includes('revenue')) ? pesos(row[key]) : String(row[key] ?? '—')}</td>)}</tr>)}</tbody></table></div> : <Empty title="Sin resultados" detail="Prueba otro filtro." /> : <Empty title="Lista para consultar" detail="Selecciona los filtros y ejecuta la consulta." />}</div></div></div><div className="architecture-band"><span>DE LOS DATOS A LA PREGUNTA</span><div><b>14 CSV</b><Arrow /><b>MongoDB</b><b>Cassandra</b><b>Dgraph</b><Arrow /><b>Atlas</b></div><p>La carga inicial construye documentos, tablas por consulta y un grafo de relaciones a partir del mismo conjunto.</p></div></main>}

      <footer className="footer"><span>✳ atlas <small>Laboratorio de bases de datos no relacionales</small></span><span>Importes en u.m.; los CSV no especifican divisa. <span className="footer-separator">/</span> ITESO</span></footer>
    </div>
    <nav className="mobile-nav" aria-label="Navegación móvil">{tabs.map(item => <button key={item.id} onClick={() => navigate(item.id)} className={tab === item.id ? 'active' : ''}><span>{item.number}</span>{item.title}</button>)}</nav>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
