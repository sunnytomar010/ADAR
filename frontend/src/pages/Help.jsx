import Layout from "../components/Layout";
import { BadgeQuestionMark } from "lucide-react";
import { useState } from "react";


const Help = () => {
  const [activeTab, setActiveTab] = useState('basic');
  const [platformTab, setPlatformTab] = useState('html');

  return (
    <Layout title="Help">
      <div className="flex items-center space-x-2">
        <h1
          className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}
        >
          Help & Documentation
        </h1>
        <BadgeQuestionMark className="w-8 h-8 text-[#053196]" />
      </div>

      <hr className="border-dotted border-blue-900 mt-3" />
      <div className="mt-6">
  {/* Heading */}
  <h1
    className="text-3xl mb-2"
    style={{ fontFamily: "Chillax", fontWeight: 700 }}
  >
    Client Integration Guide
  </h1>
  <p
    className="text-gray-700 mb-6"
    style={{ fontFamily: "Chillax", fontWeight: 500 }}
  >
    Integrate ADAR security monitoring into your website with a simple script tag. 
    No installation required - just add the script and configure your API key.
  </p>

  {/* Step 1 */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Step 1: Add ADAR Security Script
    </h2>
    <p className="text-gray-700 mb-3">
      Add this script tag to the head section of your HTML pages:
    </p>
    <pre
      className="bg-indigo-200 p-4 rounded-md text-sm overflow-x-auto select-all"
      style={{ fontFamily: "Chillax", fontWeight: 500 }}
    >
{`<!-- ADAR Security Script -->
<script
  src="http://localhost:8000/api/monitor"
  data-key="adar_376525f99941f4d2f9c9520c55f6e870984fc61031918xxxx"
>
</script>`}
    </pre>
  </div>

  {/* Step 2 */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Step 2: Get Your API Key
    </h2>
    <p className="text-gray-700 mb-3">
      Each website gets a unique API key. Replace the example key with your actual key:
    </p>
    <div className="bg-yellow-50 p-4 rounded-md">
      <p className="text-yellow-800 font-semibold mb-2">Where to find your API key:</p>
      <ul className="list-disc list-inside text-yellow-700 space-y-1">
        <li>Go to Dashboard → Sites → Your Website</li>
        <li>Copy the API key from the site details</li>
        <li>Replace the data-key attribute with your key</li>
      </ul>
    </div>
  </div>

  {/* Step 3 */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Step 3: Automatic Protection
    </h2>
    <p className="text-gray-700 mb-3">
      Once added, ADAR automatically monitors and protects against:
    </p>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-green-50 p-3 rounded-md">
        <h4 className="font-semibold text-green-800">🛡️ Protection Features</h4>
        <ul className="text-sm text-green-700 mt-2 space-y-1">
          <li>• SQL Injection attacks</li>
          <li>• Cross-Site Scripting (XSS)</li>
          <li>• Brute Force attempts</li>
          <li>• DDoS attacks</li>
          <li>• Malware detection</li>
        </ul>
      </div>
      <div className="bg-blue-50 p-3 rounded-md">
        <h4 className="font-semibold text-blue-800">📊 Monitoring Features</h4>
        <ul className="text-sm text-blue-700 mt-2 space-y-1">
          <li>• Real-time threat detection</li>
          <li>• IP reputation checking</li>
          <li>• Geographic location tracking</li>
          <li>• Behavioral analysis</li>
          <li>• Automated alerts</li>
        </ul>
      </div>
    </div>
  </div>

  {/* Configuration Options */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Configuration Options
    </h2>
    
    {/* Tabs Navigation */}
    <div className="border-b border-gray-200 mb-4">
      <nav className="-mb-px flex space-x-8">
        <button
          onClick={() => setActiveTab('basic')}
          className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
            activeTab === 'basic'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          Basic Configuration
        </button>
        <button
          onClick={() => setActiveTab('advanced')}
          className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
            activeTab === 'advanced'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          Advanced Configuration
        </button>
      </nav>
    </div>

    {/* Tab Content */}
    <div className="bg-gray-50 p-4 rounded-md">
      {activeTab === 'basic' ? (
        <div>
          <h3 className="font-semibold text-lg mb-2">Basic Configuration</h3>
          <pre className="bg-gray-200 p-3 rounded text-xs overflow-x-auto">
{`<script
  src="http://localhost:8000/api/monitor"
  data-key="your-api-key-here"
  data-endpoint="https://your-site.com"
  data-debug="false"
>
</script>`}
          </pre>
        </div>
      ) : (
        <div>
          <h3 className="font-semibold text-lg mb-2">Advanced Configuration</h3>
          <pre className="bg-gray-200 p-3 rounded text-xs overflow-x-auto">
{`<script
  src="http://localhost:8000/api/monitor"
  data-key="your-api-key-here"
  data-endpoint="https://your-site.com"
  data-block-sql="true"
  data-block-xss="true"
  data-rate-limit="100"
  data-webhook="https://your-site.com/webhook"
  data-debug="false"
>
</script>`}
          </pre>
        </div>
      )}
    </div>
  </div>

  {/* Platform Integration Examples */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Platform Integration Examples
    </h2>
    
    {/* Platform Tabs Navigation */}
    <div className="border-b border-gray-200 mb-4">
      <nav className="-mb-px flex space-x-8">
        <button
          onClick={() => setPlatformTab('html')}
          className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
            platformTab === 'html'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          HTML Website
        </button>
        <button
          onClick={() => setPlatformTab('react')}
          className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
            platformTab === 'react'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          React Application
        </button>
        <button
          onClick={() => setPlatformTab('wordpress')}
          className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
            platformTab === 'wordpress'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          WordPress Site
        </button>
      </nav>
    </div>

    {/* Platform Tab Content */}
    <div className="space-y-4">
      {platformTab === 'html' && (
        <div className="bg-blue-50 p-4 rounded-md">
          <h3 className="font-semibold text-lg mb-2">HTML Website</h3>
          <pre className="bg-blue-100 p-3 rounded text-xs overflow-x-auto">
{`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Your Website</title>
    
    <!-- ADAR Security Script -->
    <script
      src="http://localhost:8000/api/monitor"
      data-key="adar_376525f99941f4d2f9c9520c55f6e870984fc61031918xxxx"
    >
    </script>
</head>
<body>
    <h1>Welcome to Your Website</h1>
    <!-- Your content here -->
</body>
</html>`}
          </pre>
        </div>
      )}
      
      {platformTab === 'react' && (
        <div className="bg-green-50 p-4 rounded-md">
          <h3 className="font-semibold text-lg mb-2">React Application</h3>
          <pre className="bg-green-100 p-3 rounded text-xs overflow-x-auto">
{`// public/index.html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <link rel="icon" href="%PUBLIC_URL%/favicon.ico" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>React App</title>
    
    <!-- ADAR Security Script -->
    <script
      src="http://localhost:8000/api/monitor"
      data-key="adar_376525f99941f4d2f9c9520c55f6e870984fc61031918xxxx"
    >
    </script>
</head>
<body>
    <div id="root"></div>
</body>
</html>`}
          </pre>
        </div>
      )}
      
      {platformTab === 'wordpress' && (
        <div className="bg-purple-50 p-4 rounded-md">
          <h3 className="font-semibold text-lg mb-2">WordPress Site</h3>
          <pre className="bg-purple-100 p-3 rounded text-xs overflow-x-auto">
{`// Add to theme's header.php or via WordPress admin
<!-- Appearance → Theme Editor → header.php -->

<head>
    <!-- Existing head content -->
    
    <!-- ADAR Security Script -->
    <script
      src="http://localhost:8000/api/monitor"
      data-key="adar_376525f99941f4d2f9c9520c55f6e870984fc61031918xxxx"
    >
    </script>
</head>`}
          </pre>
        </div>
      )}
    </div>
  </div>

  {/* Data Attributes */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Available Data Attributes
    </h2>
    <div className="bg-gray-50 p-4 rounded-md">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2">Attribute</th>
            <th className="text-left py-2">Description</th>
            <th className="text-left py-2">Default</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-key</td>
            <td className="py-2">Your unique API key</td>
            <td className="py-2 text-red-600">Required</td>
          </tr>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-endpoint</td>
            <td className="py-2">Your website URL</td>
            <td className="py-2">Auto-detected</td>
          </tr>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-block-sql</td>
            <td className="py-2">Block SQL injection</td>
            <td className="py-2">true</td>
          </tr>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-block-xss</td>
            <td className="py-2">Block XSS attacks</td>
            <td className="py-2">true</td>
          </tr>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-rate-limit</td>
            <td className="py-2">Requests per minute</td>
            <td className="py-2">100</td>
          </tr>
          <tr className="border-b">
            <td className="py-2 font-mono text-xs">data-debug</td>
            <td className="py-2">Enable debug mode</td>
            <td className="py-2">false</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  {/* Backup Agent Download */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Backup Agent Download
    </h2>
    <p className="text-gray-700 mb-3">
      Download and install the ADAR Backup Agent to enable automated backup and recovery features for your website.
    </p>
    
    <div className="bg-green-50 p-4 rounded-md">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-green-800 text-lg">ADAR Backup Agent</h3>
          <p className="text-green-700 text-sm">Version 1.0.0 | Windows x64 | 15.2 MB</p>
        </div>
      </div>
      
      <div className="space-y-3">
        <button
            onClick={() => {
              const token = localStorage.getItem('token');
              const downloadUrl = 'http://localhost:5000/downloads/adar-backup-agent.exe';
              
              if (!token) {
                alert('Authentication required. Please login first.');
                return;
              }
              
              // Use fetch for authenticated download
              fetch(downloadUrl, {
                method: 'GET',
                headers: {
                  'Authorization': `Bearer ${token}`
                }
              })
              .then(response => {
                if (response.ok) {
                  return response.blob();
                } else if (response.status === 401) {
                  throw new Error('Authentication required');
                } else {
                  throw new Error('Download failed');
                }
              })
              .then(blob => {
                // Create download link
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'adar-backup-agent.exe';
                link.style.display = 'none';
                document.body.appendChild(link);
                link.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(link);
              })
              .catch(error => {
                console.error('Download error:', error);
                alert('Download failed: ' + error.message);
              });
            }}
            className="group relative w-full bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white px-8 py-4 rounded-xl font-semibold transition-all duration-200 transform hover:scale-[1.02] shadow-lg hover:shadow-xl flex items-center justify-center space-x-3"
          >
            <svg className="w-6 h-6 transition-transform duration-500 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <span className="text-lg">Download Backup Agent (.exe)</span>
          </button>
        
        <div className="text-green-700 text-sm space-y-2">
          <p><strong>Features:</strong></p>
          <ul className="list-disc list-inside space-y-1 ml-4">
            <li>• Automated website backups</li>
            <li>• Real-time file monitoring</li>
            <li>• One-click recovery</li>
            <li>• Cloud storage integration</li>
            <li>• Scheduled backup options</li>
          </ul>
        </div>
      </div>
    </div>
  </div>

  {/* Troubleshooting */}
  <div className="mb-6">
    <h2
      className="text-xl mb-2 text-indigo-600"
      style={{ fontFamily: "Chillax", fontWeight: 600 }}
    >
      Troubleshooting
    </h2>
    <div className="space-y-3">
      <div className="bg-red-50 p-3 rounded-md">
        <h4 className="font-semibold text-red-800">❌ Script Not Loading</h4>
        <p className="text-sm text-red-700">Check that the script URL is accessible and not blocked by CORS or CSP policies.</p>
      </div>
      <div className="bg-yellow-50 p-3 rounded-md">
        <h4 className="font-semibold text-yellow-800">⚠️ Invalid API Key</h4>
        <p className="text-sm text-yellow-700">Verify your API key is correct and matches the site configuration in ADAR dashboard.</p>
      </div>
      <div className="bg-blue-50 p-3 rounded-md">
        <h4 className="font-semibold text-blue-800">ℹ️ No Threats Detected</h4>
        <p className="text-sm text-blue-700">Check browser console for debug messages. Enable data-debug="true" for detailed logging.</p>
      </div>
    </div>
  </div>
</div>
    </Layout>
  );
};

export default Help;
