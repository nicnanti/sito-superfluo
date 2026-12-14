import { LineChart, Line, XAxis, YAxis, ResponsiveContainer } from "recharts";

const data = [
  { date: "Mar 18", price: 2245 },
  { date: "Mar 19", price: 2260 },
  { date: "Mar 20", price: 2275 },
  { date: "Mar 21", price: 2290 },
  { date: "Mar 22", price: 2280 },
  { date: "Mar 23", price: 2310 },
  { date: "Mar 24", price: 2295 },
  { date: "Mar 25", price: 2315 },
  { date: "Mar 26", price: 2305 },
  { date: "Mar 27", price: 2340 },
  { date: "Mar 28", price: 2350 },
  { date: "Mar 29", price: 2355 },
  { date: "Mar 30", price: 2380 },
];

const GoldChart = () => {
  return (
    <div className="flex flex-col h-full p-6">
      <p className="text-xs tracking-widest uppercase text-center">Gold</p>
      <div className="flex-1 mt-4 pb-2" style={{ minHeight: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10, fontFamily: "'Europa Grotesk', sans-serif" }}
              tickLine={false}
              axisLine={false}
              interval={2}
            />
            <YAxis
              tick={{ fontSize: 10, fontFamily: "'Europa Grotesk', sans-serif" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `$${v}`}
              domain={[2240, 2380]}
              width={45}
            />
            <Line
              type="monotone"
              dataKey="price"
              stroke="hsl(0, 0%, 8%)"
              strokeWidth={1.5}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default GoldChart;
