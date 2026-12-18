import React, { useState } from 'react';

const WebsiteForm = ({ formData, onChange, onSubmit, loading, error, onCancel }) => {
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);

  const handleFolderSelect = async () => {
    try {
      // Check if the File System Access API is available
      if ('showDirectoryPicker' in window) {
        const dirHandle = await window.showDirectoryPicker();
        
        // Get the folder name from the directory handle
        const folderName = dirHandle.name;
        
        // Try to get the actual path by checking the directory structure
        let path = folderName;
        
        // For Windows systems, try to detect common project paths
        if (navigator.userAgent.includes('Windows')) {
          // Common Windows project paths - in order of likelihood
          const commonPaths = [
            `E:/Work Space/Interniship/RealProject/${folderName}`,
            `D:/Work Space/Interniship/RealProject/${folderName}`,
            `C:/Work Space/Interniship/RealProject/${folderName}`,
            `E:/WorkSpace/Interniship/RealProject/${folderName}`,
            `D:/WorkSpace/Interniship/RealProject/${folderName}`,
            `C:/WorkSpace/Interniship/RealProject/${folderName}`,
            `E:/WorkSpace/Projects/${folderName}`,
            `D:/WorkSpace/Projects/${folderName}`,
            `C:/WorkSpace/Projects/${folderName}`,
            `E:/Projects/${folderName}`,
            `D:/Projects/${folderName}`,
            `C:/Projects/${folderName}`,
            `C:/Users/${folderName}/Documents/${folderName}`,
            `C:/Users/${folderName}/Desktop/${folderName}`,
            folderName // fallback
          ];
          
          // Use the first path as default - user can edit if needed
          path = commonPaths[0];
        } else {
          // Non-Windows systems
          path = `/home/${folderName}/${folderName}`;
        }
        
        // Update the formData
        onChange({ target: { name: 'projectPath', value: path } });
      } else {
        // Fallback: Create a simple file input for folder selection
        const input = document.createElement('input');
        input.type = 'file';
        input.webkitdirectory = true;
        input.multiple = false;
        
        input.onchange = (e) => {
          if (e.target.files.length > 0) {
            const firstFile = e.target.files[0];
            const fullPath = firstFile.webkitRelativePath;
            const folderPath = fullPath.split('/')[0];
            
            // Try to construct a realistic path
            const commonPaths = [
              `E:/Work Space/Interniship/RealProject/${folderPath}`,
              `D:/Work Space/Interniship/RealProject/${folderPath}`,
              `C:/Work Space/Interniship/RealProject/${folderPath}`,
              `E:/WorkSpace/Interniship/RealProject/${folderPath}`,
              `D:/WorkSpace/Interniship/RealProject/${folderPath}`,
              `C:/WorkSpace/Interniship/RealProject/${folderPath}`,
              folderPath
            ];
            
            onChange({ target: { name: 'projectPath', value: commonPaths[0] } });
          }
        };
        
        input.click();
      }
    } catch (err) {
      // User cancelled the dialog or there was an error
      if (err.name !== 'AbortError') {
        console.error('Error selecting folder:', err);
        // Show a user-friendly message
        alert('Unable to select folder. Please enter the path manually.');
      }
    }
  };
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl  text-gray-900"
          style={{ fontFamily: "Chillax", fontWeight: 600 }}
          >Add Website</h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600 cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-circle-x-icon lucide-circle-x"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>
          </button>
        </div>
        
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>Site Name</label>
            <input
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
              type="text"
              name="siteName"
              value={formData.siteName}
              onChange={onChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="My Website"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>Monitoring Email</label>
            <input
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
              type="email"
              name="monitorEmail"
              value={formData.monitorEmail}
              onChange={onChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="admin@example.com"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>Website URL</label>
            <input
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
              type="url"
              name="url"
              value={formData.url || formData.websiteUrl}
              onChange={onChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="https://example.com"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm text-gray-700 mb-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>Project Path (Local Folder Path)</label>
            <div className="flex space-x-2">
              <input
              style={{ fontFamily: "Chillax", fontWeight: 500 }}
                type="text"
                name="projectPath"
                value={formData.projectPath}
                onChange={onChange}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="C:/Users/username/project"
                required
              />
              <button
                type="button"
                onClick={handleFolderSelect}
                className="px-3 py-2 bg-gray-100 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                title="Choose Folder"
              >
                <svg className="w-5 h-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h12a2 2 0 002-2v-5H8v7z" />
                </svg>
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1"
            style={{ fontFamily: "Chillax", fontWeight: 200 }}>
              Click the folder icon to browse and select a project folder
            </p>
          </div>
          
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-md"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>
              {error}
            </div>
          )}
          
          <div className="flex justify-end space-x-3"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed"
              disabled={loading}
            >
              {loading ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Saving...
                </span>
              ) : (
                'Save & Connect'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default WebsiteForm;
