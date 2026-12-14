export interface CityConfig {
  name: string;
  nativeName: string;
  locale: string;
  url: string;
}

export const CITIES: CityConfig[] = [
  {
    name: "Bogotá",
    nativeName: "Bogotá",
    locale: "es",
    url: "https://api.open-meteo.com/v1/forecast?latitude=4.6097&longitude=-74.0817&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=America/Bogota&forecast_days=5"
  },
  {
    name: "Osaka",
    nativeName: "大阪",
    locale: "ja",
    url: "https://api.open-meteo.com/v1/forecast?latitude=34.6937&longitude=135.5023&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Asia/Tokyo&forecast_days=5"
  },
  {
    name: "Honolulu",
    nativeName: "Honolulu",
    locale: "en",
    url: "https://api.open-meteo.com/v1/forecast?latitude=21.3069&longitude=-157.8583&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Pacific/Honolulu&forecast_days=5"
  },
  {
    name: "New Orleans",
    nativeName: "New Orleans",
    locale: "en",
    url: "https://api.open-meteo.com/v1/forecast?latitude=29.9511&longitude=-90.0715&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=America/Chicago&forecast_days=5"
  },
  {
    name: "Kathmandu",
    nativeName: "काठमाडौं",
    locale: "ne",
    url: "https://api.open-meteo.com/v1/forecast?latitude=27.7172&longitude=85.3240&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Asia/Kathmandu&forecast_days=5"
  },
  {
    name: "Volos",
    nativeName: "Βόλος",
    locale: "el",
    url: "https://api.open-meteo.com/v1/forecast?latitude=39.3621&longitude=22.9420&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Europe/Athens&forecast_days=5"
  },
  {
    name: "Saint Petersburg",
    nativeName: "Санкт-Петербург",
    locale: "ru",
    url: "https://api.open-meteo.com/v1/forecast?latitude=59.9343&longitude=30.3351&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Europe/Moscow&forecast_days=5"
  },
  {
    name: "Lagos",
    nativeName: "Lagos",
    locale: "en",
    url: "https://api.open-meteo.com/v1/forecast?latitude=6.5244&longitude=3.3792&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Africa/Lagos&forecast_days=5"
  },
  {
    name: "Caltagirone",
    nativeName: "Caltagirone",
    locale: "it",
    url: "https://api.open-meteo.com/v1/forecast?latitude=37.2382&longitude=14.5131&current=temperature_2m,weathercode&daily=weathercode,temperature_2m_max&timezone=Europe/Rome&forecast_days=5"
  }
];

export const WEATHER_ICONS: Record<number, string> = {
  0: "☀️",
  1: "🌤️",
  2: "⛅",
  3: "☁️",
  45: "🌫️",
  48: "🌫️",
  51: "🌦️",
  53: "🌦️",
  55: "🌧️",
  61: "🌧️",
  63: "🌧️",
  65: "🌧️",
  71: "🌨️",
  73: "🌨️",
  75: "❄️",
  80: "🌦️",
  81: "🌧️",
  82: "⛈️",
  95: "⛈️",
  96: "⛈️",
  99: "⛈️",
};

export function getWeatherIcon(code: number): string {
  return WEATHER_ICONS[code] ?? "☁️";
}

export interface WeatherData {
  nativeName: string;
  locale: string;
  currentTemp: number;
  currentCode: number;
  daily: { day: string; code: number; tempMax: number }[];
}

function getLocalizedDayName(dateStr: string, locale: string): string {
  const date = new Date(dateStr + "T00:00:00");
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date).toLowerCase();
}

export async function fetchAllWeather(): Promise<WeatherData[]> {
  const results = await Promise.all(
    CITIES.map(async (city) => {
      try {
        const res = await fetch(city.url);
        if (!res.ok) return null;
        const data = await res.json();
        if (data.current?.temperature_2m == null || !data.daily?.time?.length) return null;
        const daily = (data.daily.time as string[]).map((t: string, i: number) => ({
          day: getLocalizedDayName(t, city.locale),
          code: data.daily.weathercode[i] as number,
          tempMax: Math.round(data.daily.temperature_2m_max[i] as number),
        }));
        if (daily.length === 0) return null;
        return {
          nativeName: city.nativeName,
          locale: city.locale,
          currentTemp: Math.round(data.current.temperature_2m as number),
          currentCode: data.current.weathercode ?? 3,
          daily,
        };
      } catch {
        return null;
      }
    })
  );
  // Filter out failed cities
  return results.filter((r): r is WeatherData => r !== null && r.daily.length > 0);
}

function getSlotIndex(): number {
  const now = new Date();
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  return Math.floor(minutesSinceMidnight / 15) % CITIES.length;
}

export { getSlotIndex };
