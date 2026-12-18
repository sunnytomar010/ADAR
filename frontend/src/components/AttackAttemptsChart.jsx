import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
);
 const getFontSize = () => {
  if (window.innerWidth < 640) return 12;   // mobile
  if (window.innerWidth < 1024) return 14;  // tablet
  return 17; }

const AttackAttemptsChart = ({ labels, totalData, blockedData }) => {
  const data = {
    labels,
    datasets: [
      {
        label: "Total Attacks",
        data: totalData,
        fill: true,
        backgroundColor: "rgba(220, 38, 38, 0.2)", // red with opacity
        borderColor: "rgba(220, 38, 38, 1)", // red
        tension: 0.3,
      },
      {
        label: "Blocked",
        data: blockedData,
        fill: true,
        backgroundColor: "rgba(34, 197, 94, 0.2)", // green with opacity
        borderColor: "rgba(34, 197, 94, 1)", // green
        tension: 0.3,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
      },
      title: {
        display: true,
        text: "Attack Attempts Over Time",
        font: {
          family: "General",
          weight: "600",
          size: getFontSize(),
        },
        color: "#021A54",
      },
    },
    scales: {
      y: {
        beginAtZero: true,
      },
    },
  };
 
  return (
    <div className="w-full h-full">
      <Line options={options} data={data} />
    </div>
    
  );
};

export default AttackAttemptsChart;
