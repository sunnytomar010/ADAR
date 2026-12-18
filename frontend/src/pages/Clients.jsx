import { useEffect, useState } from "react";
import { Sidebar } from "../components/Sidebar";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Menu } from "lucide-react";
import { useUser } from "../lib/UserContext";

const Clients = () => {
  const [clients, setClients] = useState([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", domain: "", baseUrl: "" });
  const [callData, setCallData] = useState({ clientId: "", endpoint: "", method: "GET", payload: "", apiKeyPlain: "" });
  const [callResult, setCallResult] = useState(null);
  const { user } = useUser();

  const API_BASE = import.meta.env.VITE_BACKEND2_URL || "http://localhost:5000";
  const token = localStorage.getItem('accessToken');

  useEffect(() => {
    fetchClients();
  }, []);

  // Fetch all clients
  const fetchClients = async () => {
    if (!token) return console.error("No access token found");

    try {
      const response = await fetch(`${API_BASE}/api/clients`, {
        headers: { "Authorization": `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        setClients(data.clients || []);
      } else {
        const error = await response.json();
        console.error("Failed to fetch clients:", error.message || response.statusText);
      }
    } catch (error) {
      console.error("Failed to fetch clients:", error);
    }
  };

  // Create new client
  const createClient = async () => {
    if (!token) return console.error("No access token found");

    try {
      const response = await fetch(`${API_BASE}/api/clients/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(newClient),
      });

      if (response.ok) {
        const data = await response.json();
        alert(`Client created! API Key: ${data.apiKey}`);
        setNewClient({ name: "", domain: "", baseUrl: "" });
        fetchClients();
      } else {
        const error = await response.json();
        console.error("Failed to create client:", error.message);
        alert(`Failed to create client: ${error.message}`);
      }
    } catch (error) {
      console.error("Failed to create client:", error);
    }
  };

  // Call client API
  const callClientApi = async () => {
    if (!token) return console.error("No access token found");

    try {
      const response = await fetch(`${API_BASE}/api/clients/call`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          ...callData,
          payload: callData.payload ? JSON.parse(callData.payload) : {}
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setCallResult(data.data);
      } else {
        const error = await response.json();
        setCallResult(error.message);
      }
    } catch (error) {
      console.error("Failed to call client API:", error);
      setCallResult("Error calling API");
    }
  };

  // Revoke client
  const revokeClient = async (clientId) => {
    if (!token) return console.error("No access token found");
    if (!confirm("Are you sure you want to revoke this client?")) return;

    try {
      const response = await fetch(`${API_BASE}/api/clients/revoke/${clientId}`, {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`
        },
      });

      if (response.ok) {
        alert("Client revoked");
        fetchClients();
      } else {
        const error = await response.json();
        alert(`Failed to revoke client: ${error.message}`);
      }
    } catch (error) {
      console.error("Failed to revoke client:", error);
    }
  };

  return (
    <section className="min-h-screen w-screen relative bg-black overflow-x-hidden">
      {/* Background */}
      <div className="absolute inset-0 z-0" style={{ background: "radial-gradient(ellipse 100% 100% at 50% 0%, rgba(139,92,246,0.25), transparent 100%), #000000" }} />

      {/* Sidebar overlay */}
      {isSidebarOpen && <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />}

      {/* Sidebar */}
      <div className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ease-in-out ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}>
        <Sidebar />
      </div>

      {/* Main content */}
      <div className={`relative z-10 flex flex-col transition-all duration-300 ${isSidebarOpen ? "md:ml-80" : "ml-0 md:ml-80"}`}>
        <header className="flex items-center justify-between px-4 py-4 border-b border-purple-900/50 bg-black/60 backdrop-blur-md md:hidden">
          <button onClick={() => setIsSidebarOpen((v) => !v)} className="text-purple-300 hover:text-white">
            <Menu className="w-7 h-7" />
          </button>
          <h1 className="text-lg font-semibold text-purple-100">Clients</h1>
        </header>

        <main className="flex-1 pt-6 px-4 sm:px-6 lg:px-8">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-purple-50 break-words">Client Management</h1>
          <hr className="border-dotted border-purple-200 my-4" />

          <div className="space-y-6">
            {/* Create Client */}
            <Card>
              <CardHeader><CardTitle>Create New Client</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <Input placeholder="Name" value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} />
                  <Input placeholder="Domain" value={newClient.domain} onChange={(e) => setNewClient({ ...newClient, domain: e.target.value })} />
                  <Input placeholder="Base URL" value={newClient.baseUrl} onChange={(e) => setNewClient({ ...newClient, baseUrl: e.target.value })} />
                  <Button onClick={createClient}>Create Client</Button>
                </div>
              </CardContent>
            </Card>

            {/* List Clients */}
            <Card>
              <CardHeader><CardTitle>All Clients</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {clients.map((client) => (
                    <div key={client._id} className="flex justify-between items-center p-2 border rounded">
                      <div>
                        <p>{client.name} - {client.domain}</p>
                        <p>Status: {client.status}</p>
                      </div>
                      <div className="space-x-2">
                        <Button variant="destructive" onClick={() => revokeClient(client._id)}>Revoke</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Call Client API */}
            <Card>
              <CardHeader><CardTitle>Call Client API</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <select value={callData.clientId} onChange={(e) => setCallData({ ...callData, clientId: e.target.value })} className="w-full p-2 border rounded">
                    <option value="">Select Client</option>
                    {clients.map((client) => (
                      <option key={client._id} value={client._id}>{client.name} - {client.domain}</option>
                    ))}
                  </select>
                  <Input placeholder="Endpoint" value={callData.endpoint} onChange={(e) => setCallData({ ...callData, endpoint: e.target.value })} />
                  <select value={callData.method} onChange={(e) => setCallData({ ...callData, method: e.target.value })} className="w-full p-2 border rounded">
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>
                  <Input placeholder="Payload (JSON)" value={callData.payload} onChange={(e) => setCallData({ ...callData, payload: e.target.value })} />
                  <Input placeholder="API Key Plain" value={callData.apiKeyPlain} onChange={(e) => setCallData({ ...callData, apiKeyPlain: e.target.value })} />
                  <Button onClick={callClientApi}>Call API</Button>
                  {callResult && <pre className="mt-4 p-2 bg-gray-100 rounded">{JSON.stringify(callResult, null, 2)}</pre>}
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </section>
  );
};

export default Clients;
