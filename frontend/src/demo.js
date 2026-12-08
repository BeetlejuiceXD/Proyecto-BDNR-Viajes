import data from './demo-data.json';

const number = value => Number(value || 0);
const destinationById = new Map(data.destinations.map(row => [row.destination_id, row]));
const activityById = new Map(data.activities.map(row => [row.activity_id, row]));
const userById = new Map(data.users.map(row => [row.user_id, row]));
const confirmed = data.reservations.filter(row => row.status === 'confirmed');

export const demoUsers = data.users.map(({ user_id, user_name }) => ({ user_id, user_name }));
export const demoHotelNames = [...new Set(data.tarifas_hotel.map(row => row.hotel_name))].sort((a, b) => a.localeCompare(b));

export const demoDestinations = data.destinations.map(row => ({
  destination_id: row.destination_id,
  destination_name: row.destination_name,
  location: row.location,
  category: { category_name: row.category },
  pais: { name: row.country, code: row.code, region: { name: row.region } },
  visits: new Set(confirmed.filter(item => item.destination_id === row.destination_id).map(item => item.user_id)).size,
}));

export function demoOverview() {
  const top = new Map();
  for (const row of confirmed) {
    const item = top.get(row.destination_id) || { destination_id: row.destination_id, visits: 0, revenue: 0 };
    item.visits++;
    item.revenue += number(row.price);
    top.set(row.destination_id, item);
  }
  return {
    reservations: data.reservations.length,
    confirmed: confirmed.length,
    packages: data.packages.length,
    top_destinations: [...top.values()].sort((a, b) => b.visits - a.visits || b.revenue - a.revenue).slice(0, 6),
  };
}

export function demoDestination(id) {
  const place = demoDestinations.find(item => item.destination_id === id);
  if (!place) return null;
  const hotels = data.hotels.filter(row => row.destination_id === id).map(row => ({ ...row, rating: number(row.rating), price: number(row.price), available_rooms: number(row.available_rooms) }));
  return {
    place: { ...place, hospedaje: hotels.map(hotel => ({
      hotel_id: hotel.hotel_id, hotel_name: hotel.hotel_name, stars: Math.round(hotel.rating), price: hotel.price,
      tiene_actividad: data.hotel_activities.filter(link => link.hotel_id === hotel.hotel_id).map(link => activityById.get(link.activity_id)).filter(Boolean).map(activity => ({ ...activity, price: number(activity.price) })),
    })) },
    packages: data.packages.filter(row => row.destination_id === id).map(row => ({ ...row, final_price: number(row.final_price) })).sort((a, b) => a.final_price - b.final_price).slice(0, 12),
    hotels: hotels.sort((a, b) => b.rating - a.rating).slice(0, 12),
    flights: data.flights.filter(row => row.destination_id === id).map(row => ({ ...row, price: number(row.price), available_seats: number(row.available_seats) })).sort((a, b) => a.price - b.price).slice(0, 12),
    activities: data.activities.filter(row => row.destination_id === id).map(row => ({ ...row, price: number(row.price) })),
    availability: hotels.map(row => ({ hotel_id: row.hotel_id, hotel_name: row.hotel_name, available_rooms: row.available_rooms, start_date: '2026-01-01', end_date: '2026-12-31' })),
  };
}

export function demoProfile(id) {
  const user = userById.get(id);
  if (!user) return null;
  const visits = [...new Set(confirmed.filter(row => row.user_id === id).map(row => row.destination_id))];
  const friends = data.friends.filter(row => row.user_id === id).map(row => userById.get(row.friend_id)).filter(Boolean).map(friend => ({
    user_id: friend.user_id, user_name: friend.user_name,
    destino: [...new Set(confirmed.filter(row => row.user_id === friend.user_id).map(row => row.destination_id))].map(destination_id => demoDestinations.find(item => item.destination_id === destination_id)).filter(Boolean),
    hizo_actividad: data.user_activities.filter(row => row.user_id === friend.user_id).map(row => activityById.get(row.activity_id)).filter(Boolean).map(activity => ({ ...activity, price: number(activity.price) })),
  }));
  const reservations = data.reservations.filter(row => row.user_id === id).map(row => ({
    user_id: id, status: row.status, reservation_time: row.booking_date, reservation_id: row.reservation_id,
    destination_name: row.destination_name, hotel_name: row.hotel_name, id_flight: row.id_flight,
  })).sort((a, b) => b.reservation_time.localeCompare(a.reservation_time));
  return {
    traveler: { user_id: id, user_name: user.user_name, destino: visits.map(destination_id => demoDestinations.find(item => item.destination_id === destination_id)).filter(Boolean), amigo: friends },
    itineraries: data.itineraries.filter(row => row.user_id === id).sort((a, b) => b.start_date.localeCompare(a.start_date)).slice(0, 20),
    reservations,
    reservation_summary: data.reservations.filter(row => row.user_id === id).map(row => ({ status: row.status, destination_name: row.destination_name, booking_date: row.booking_date })),
    searches: data.searches.filter(row => row.user_id === id).map(row => ({ ...row, search_time: row.search_date, travelers_count: number(row.travelers_count) })).sort((a, b) => b.search_time.localeCompare(a.search_time)),
  };
}

export function recommendations(profile) {
  const visited = new Set((profile?.traveler?.destino || []).map(row => row.destination_id));
  const suggestions = new Map();
  for (const friend of profile?.traveler?.amigo || []) {
    for (const place of friend.destino || []) {
      if (visited.has(place.destination_id)) continue;
      const item = suggestions.get(place.destination_id) || { place, friends: [] };
      if (!item.friends.includes(friend.user_name)) item.friends.push(friend.user_name);
      suggestions.set(place.destination_id, item);
    }
  }
  return [...suggestions.values()].sort((a, b) => b.friends.length - a.friends.length || a.place.destination_name.localeCompare(b.place.destination_name)).slice(0, 8);
}

export function demoLab(query, filters) {
  let rows;
  if (query === 'top_destinations') {
    const groups = new Map();
    for (const row of confirmed.filter(item => item.season === filters.season)) {
      const item = groups.get(row.destination_name) || { destination_name: row.destination_name, sales: 0, total: 0 };
      item.sales++;
      item.total += number(row.price);
      groups.set(row.destination_name, item);
    }
    rows = [...groups.values()].map(({ total, ...item }) => ({ ...item, average_price: total / item.sales })).sort((a, b) => b.sales - a.sales || b.average_price - a.average_price).slice(0, 10);
  } else if (query === 'top_hotels') {
    rows = data.hotels.filter(row => row.price_range === filters.price_range).map(row => ({ hotel_name: row.hotel_name, rating: number(row.rating), price_range: row.price_range, price: number(row.price) })).sort((a, b) => b.rating - a.rating).slice(0, 10);
  } else if (query === 'revenue') {
    const groups = new Map();
    for (const row of confirmed.filter(item => number(item.year) === number(filters.year))) {
      const item = groups.get(row.destination_name) || { destination_name: row.destination_name, total_revenue: 0, reservations: 0 };
      item.total_revenue += number(row.price);
      item.reservations++;
      groups.set(row.destination_name, item);
    }
    rows = [...groups.values()].sort((a, b) => b.total_revenue - a.total_revenue);
  } else {
    rows = data.tarifas_hotel.filter(row => row.hotel_name === filters.hotel_name).map(row => ({ ...row, price: number(row.price) })).sort((a, b) => a.date.localeCompare(b.date));
  }
  return { query, engine: query === 'hotel_rates' ? 'Cassandra' : 'MongoDB', rows };
}

