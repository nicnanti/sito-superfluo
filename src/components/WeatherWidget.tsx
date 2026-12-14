import { useState, useEffect, useRef, useCallback } from "react";
import { fetchAllWeather, getSlotIndex, getWeatherIcon, type WeatherData } from "@/lib/weather";


const CACHE_KEY = "weather_cache";
const CACHE_TTL = 86400 * 1000; // 24h

function getCachedWeather(): WeatherData[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return data;
  } catch {
    return null;
  }
}

function setCachedWeather(data: WeatherData[]) {
  localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
}

const WeatherWidget = () => {
  const [allWeather, setAllWeather] = useState<WeatherData[] | null>(null);
  const [slotIndex, setSlotIndex] = useState(getSlotIndex);
  const [visible, setVisible] = useState(true);
  const pendingSlot = useRef(slotIndex);

  // Fetch once (with 24h cache)
  useEffect(() => {
    const cached = getCachedWeather();
    if (cached) {
      setAllWeather(cached);
    }
    fetchAllWeather().then((data) => {
      setAllWeather(data);
      setCachedWeather(data);
    });
  }, []);

  // Check slot every 60s
  useEffect(() => {
    const check = () => {
      const newSlot = getSlotIndex();
      if (newSlot !== pendingSlot.current) {
        pendingSlot.current = newSlot;
        setVisible(false); // trigger fade out
      }
    };
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, []);

  // After fade out, swap city and fade in
  const handleTransitionEnd = useCallback(() => {
    if (!visible) {
      setSlotIndex(pendingSlot.current);
      setVisible(true);
    }
  }, [visible]);

  // Pick city by slot index, wrapping around available cities
  const city = allWeather && allWeather.length > 0
    ? allWeather[slotIndex % allWeather.length]
    : null;

  if (!city) {
    return (
      <div className="flex flex-col justify-between h-full p-6">
        <p className="text-xs tracking-widest uppercase text-center" style={{ fontFamily: "system-ui, sans-serif" }}>
          loading…
        </p>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col justify-between h-full p-6 transition-opacity duration-500"
      style={{ opacity: visible ? 1 : 0 }}
      onTransitionEnd={handleTransitionEnd}
    >
      {/* City name in native script */}
      <p
        className="text-xs tracking-widest uppercase text-center text-foreground"
        style={{ fontFamily: "system-ui, sans-serif" }}
      >
        {city.nativeName}
      </p>

      {/* Big temperature */}
      <div className="flex flex-col items-center">
        <div className="relative">
          <span className="text-[120px] leading-none text-accent">
            {city.currentTemp}
          </span>
          <span className="absolute top-4 -right-4 w-3 h-3 rounded-full border-2 border-accent" />
        </div>
      </div>

      {/* 5-day forecast */}
      <div className="flex justify-between items-end">
        {city.daily.map((d, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-[10px] tracking-wide">{d.day}</span>
            <span className="text-sm">{getWeatherIcon(d.code)}</span>
            <span className="text-xs text-accent">{d.tempMax}°</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default WeatherWidget;
