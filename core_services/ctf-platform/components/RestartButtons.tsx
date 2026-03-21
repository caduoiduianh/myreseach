"use client";
import { useState } from "react";

export default function RestartButtons({ username }: { username: string }) {
  // Trạng thái để biết nút nào đang bị bấm (tránh spam)
  const [loadingService, setLoadingService] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const handleRestart = async (service: string) => {
    setLoadingService(service);
    setMessage(null);

    const safeUsername = username.toLowerCase();
    
    let containerName = `${safeUsername}_${service}`;
    
    if (safeUsername === "team2" && (service === "web" || service === "reverse")) {
        containerName = `f_team2_${service}`; 
    }

    try {
      const res = await fetch("/api/restart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, containerName, service }),
      });

      const data = await res.json();

      if (res.ok) {
        setMessage({ text: data.message, type: "success" });
      } else {
        setMessage({ text: data.error, type: "error" });
      }
    } catch (error) {
      setMessage({ text: "Lỗi kết nối đến Server BTC!", type: "error" });
    }

    setLoadingService(null);
  };

  return (
    <div className="mt-6 p-4 border border-gray-600 rounded-lg bg-gray-800">
      <h3 className="text-xl font-bold text-white mb-4">🛠️ Service Patching</h3>
      <p className="text-sm text-gray-400 mb-4">
        After SSHing into the code patch, press the corresponding button for the system to update the new code.
      </p>

      <div className="flex flex-wrap gap-4">
        {/* Web button */}
        <button
          onClick={() => handleRestart("web")}
          disabled={loadingService !== null}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-semibold disabled:opacity-50"
        >
          {loadingService === "web" ? "reloading..." : "🔄 Restart Web"}
        </button>

        {/* Crypto button */}
        <button
          onClick={() => handleRestart("crypto")}
          disabled={loadingService !== null}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded font-semibold disabled:opacity-50"
        >
          {loadingService === "crypto" ? "reloading..." : "🔄 Restart Crypto"}
        </button>

        {/* Reverse button */}
        <button
          onClick={() => handleRestart("reverse")}
          disabled={loadingService !== null}
          className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded font-semibold disabled:opacity-50"
        >
          {loadingService === "reverse" ? "reloading..." : "🔄 Restart Reverse"}
        </button>
      </div>

      {/* Message */}
      {message && (
        <div className={`mt-4 p-3 rounded ${message.type === "success" ? "bg-green-900 text-green-200" : "bg-red-900 text-red-200"}`}>
          {message.text}
        </div>
      )}
    </div>
  );
}