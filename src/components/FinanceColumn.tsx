import { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip, ReferenceLine } from "recharts";
import {
  fetchFinanceData,
  getFinanceSlotIndex,
  formatPrice,
  generateFakeHistory,
  getCachedFinance,
  setCachedFinance,
  ASSETS,
  type FinanceData,
} from "@/lib/finance";

const CACHE_KEY = "finance_cache";

const FinanceColumn = () => {
  const [allData, setAllData] = useState<FinanceData[] | null>(null);
  const [slotIndex, setSlotIndex] = useState(getFinanceSlotIndex);
  const [visible, setVisible] = useState(true);
  const pendingSlot = useRef(slotIndex);

  // Fetch once (with 24h cache)
  useEffect(() => {
    const cached = getCachedFinance();
    if (cached) { setAllData(cached); return; }

    fetchFinanceData().then((data) => {
      setAllData(data);
      setCachedFinance(data);
    });
  }, []);

  // Check slot every 60s
  useEffect(() => {
    const check = () => {
      const newSlot = getFinanceSlotIndex();
      if (newSlot !== pendingSlot.current) {
        pendingSlot.current = newSlot;
        setVisible(false);
      }
    };
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, []);

  const handleTransitionEnd = useCallback(() => {
    if (!visible) {
      setSlotIndex(pendingSlot.current);
      setVisible(true);
    }
  }, [visible]);

  const asset = allData?.[slotIndex];

  if (!asset) {
    return (
      <div className="flex flex-col justify-center items-center h-full p-6">
        <p className="text-xs tracking-widest uppercase text-center">loading…</p>
      </div>
    );
  }

  const chartData = generateFakeHistory(asset.price);
  const isPositive = asset.change >= 0;

  return (
    <div
      className="flex flex-col justify-between h-full p-6 transition-opacity duration-500"
      style={{ opacity: visible ? 1 : 0 }}
      onTransitionEnd={handleTransitionEnd}
    >
      {/* Asset name */}
      <p className="text-xs tracking-widest uppercase text-center text-foreground">
        {asset.displayName}
      </p>

      {/* Price + change */}
      <div className="flex flex-col items-center gap-1">
        <span className="text-4xl md:text-5xl leading-none text-accent font-light tabular-nums">
          {formatPrice(asset.symbol, asset.price)}
        </span>
        <span className="text-sm text-accent">
          {isPositive ? "↑" : "↓"} {isPositive ? "+" : ""}
          {asset.change.toFixed(2)}%
        </span>
      </div>

      {/* Chart */}
      <div style={{ width: "100%", height: 180 }}>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={chartData} margin={{ top: 10, right: 5, left: 0, bottom: 5 }}>
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              interval={1}
            />
            <YAxis
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={40}
              domain={["auto", "auto"]}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(0, 0%, 8%)",
                border: "none",
                borderRadius: 6,
                color: "#fff",
                fontSize: 12,
                padding: "6px 10px",
              }}
              formatter={(value: number) => [formatPrice(asset.symbol, value), ""]}
              labelStyle={{ color: "#aaa", fontSize: 10 }}
              cursor={{ stroke: "hsl(0, 0%, 8%)", strokeWidth: 1, strokeDasharray: "4 4" }}
            />
            <Line
              type="monotone"
              dataKey="price"
              stroke="hsl(0, 0%, 8%)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, fill: "hsl(0, 0%, 8%)", stroke: "hsl(0, 0%, 8%)" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default FinanceColumn;
