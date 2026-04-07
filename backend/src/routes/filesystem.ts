import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';

/**
 * Filesystem Router Configuration
 */
interface FilesystemConfig {
  // Allow access to all directories with read permission
  allowAllAccessible: boolean;
  // Blacklist of restricted paths
  restrictedPaths: string[];
  // Whitelist of allowed system paths
  allowedSystemPaths: string[];
}

const DEFAULT_CONFIG: FilesystemConfig = {
  allowAllAccessible: true,
  restrictedPaths: [
    '/root',
    '/proc',
    '/sys',
    '/dev',
    '/etc',
    '/boot',
    '/tmp',
    '/var',
    '/usr'
  ],
  allowedSystemPaths: [
    '/home',
    '/opt',
    '/mnt',
    '/media'
  ]
};

/**
 * Filesystem Router
 * Provides directory browsing capabilities for output directory selection
 */
export function createFilesystemRouter(config: Partial<FilesystemConfig> = {}): Router {
  const router = Router();
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

  /**
   * POST /api/filesystem/browse - List directories at a given path
   *
   * Request body:
   * - path: string (directory path to browse, defaults to home directory)
   *
   * Response:
   * - currentPath: string (absolute path being browsed)
   * - parentPath: string | null (parent directory path, null if at root)
   * - directories: Array of { name, path, isAccessible }
   */
  router.post('/browse', (req: Request, res: Response) => {
    try {
      const { path: requestedPath } = req.body;

      // Default to home directory if no path provided
      const browsePath = requestedPath || os.homedir();

      // Resolve to absolute path
      let absolutePath: string;
      try {
        absolutePath = path.resolve(browsePath);
      } catch {
        return res.status(400).json({
          error: 'Invalid path format',
          path: browsePath
        });
      }

      // Prevent path traversal attacks
      if (browsePath.includes('..')) {
        return res.status(400).json({
          error: 'Path traversal not allowed',
          path: browsePath
        });
      }

      // Security check: prevent accessing restricted system directories
      if (finalConfig.restrictedPaths.some(restricted => absolutePath.startsWith(restricted))) {
        const homeDir = os.homedir();
        // Exception: allow if explicitly in home directory tree
        if (!absolutePath.startsWith(homeDir)) {
          return res.status(403).json({
            error: 'Access denied: restricted system directory',
            path: absolutePath,
            hint: 'This directory is restricted for security reasons'
          });
        }
      }

      // Check if path exists and is a directory
      if (!fs.existsSync(absolutePath)) {
        return res.status(404).json({
          error: 'Directory does not exist',
          path: absolutePath
        });
      }

      const stats = fs.statSync(absolutePath);
      if (!stats.isDirectory()) {
        return res.status(400).json({
          error: 'Path is not a directory',
          path: absolutePath
        });
      }

      // Check read permissions
      try {
        fs.accessSync(absolutePath, fs.constants.R_OK);
      } catch {
        return res.status(403).json({
          error: 'No read permission for directory',
          path: absolutePath,
          hint: 'Check directory permissions or run with appropriate privileges'
        });
      }

      // List directories in current path
      const entries = fs.readdirSync(absolutePath);
      const directories: Array<{ name: string; path: string; isAccessible: boolean }> = [];

      for (const entry of entries) {
        const entryPath = path.join(absolutePath, entry);

        try {
          const entryStats = fs.statSync(entryPath);

          if (entryStats.isDirectory()) {
            // Check if directory is accessible
            let isAccessible = true;
            try {
              fs.accessSync(entryPath, fs.constants.R_OK);
            } catch {
              isAccessible = false;
            }

            // Show all directories, mark accessibility
            // Allow users to see what exists even if they can't access
            directories.push({
              name: entry,
              path: entryPath,
              isAccessible
            });
          }
        } catch {
          // Skip entries that can't be accessed
          continue;
        }
      }

      // Sort directories alphabetically
      directories.sort((a, b) => a.name.localeCompare(b.name));

      // Determine parent path
      const parentPath = absolutePath === '/' ? null : path.dirname(absolutePath);

      res.json({
        currentPath: absolutePath,
        parentPath,
        homePath: os.homedir(),
        directories,
        accessible: true
      });
    } catch (error) {
      console.error('Error browsing directory:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/filesystem/validate - Validate directory path for output
   */
  router.post('/validate', (req: Request, res: Response) => {
    try {
      const { path: requestedPath } = req.body;

      if (!requestedPath) {
        return res.status(400).json({
          error: 'Path is required'
        });
      }

      const absolutePath = path.resolve(requestedPath);

      // Check if path exists
      const exists = fs.existsSync(absolutePath);

      if (!exists) {
        // Check if parent directory exists and is writable
        const parentDir = path.dirname(absolutePath);
        const parentExists = fs.existsSync(parentDir);

        if (!parentExists) {
          return res.json({
            valid: false,
            writable: false,
            exists: false,
            error: 'Parent directory does not exist'
          });
        }

        try {
          fs.accessSync(parentDir, fs.constants.W_OK);
          return res.json({
            valid: true,
            writable: true,
            exists: false,
            message: 'Directory will be created on first use'
          });
        } catch {
          return res.json({
            valid: false,
            writable: false,
            exists: false,
            error: 'Parent directory is not writable'
          });
        }
      }

      // Check if it's a directory
      const stats = fs.statSync(absolutePath);
      if (!stats.isDirectory()) {
        return res.json({
          valid: false,
          writable: false,
          exists: true,
          error: 'Path exists but is not a directory'
        });
      }

      // Check write permissions
      try {
        fs.accessSync(absolutePath, fs.constants.W_OK);
        return res.json({
          valid: true,
          writable: true,
          exists: true
        });
      } catch {
        return res.json({
          valid: false,
          writable: false,
          exists: true,
          error: 'Directory is not writable'
        });
      }
    } catch (error) {
      console.error('Error validating directory:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/filesystem/create - Create a new directory
   *
   * Request body:
   * - parentPath: string (parent directory where to create)
   * - dirName: string (name of the new directory)
   *
   * Response:
   * - success: boolean
   * - path: string (full path of created directory)
   * - error?: string (if failed)
   */
  router.post('/create', (req: Request, res: Response) => {
    try {
      const { parentPath, dirName } = req.body;

      // Validate inputs
      if (!parentPath || !dirName) {
        return res.status(400).json({
          success: false,
          error: 'Parent path and directory name are required'
        });
      }

      // Sanitize directory name (prevent directory traversal)
      const sanitizedName = path.basename(dirName);
      if (sanitizedName !== dirName || sanitizedName.includes('..')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid directory name'
        });
      }

      // Resolve absolute paths
      const absoluteParent = path.resolve(parentPath);

      // Prevent path traversal
      if (parentPath.includes('..')) {
        return res.status(400).json({
          success: false,
          error: 'Path traversal not allowed'
        });
      }

      const newDirPath = path.join(absoluteParent, sanitizedName);

      // Security check: ensure parent is not restricted
      if (finalConfig.restrictedPaths.some(restricted => absoluteParent.startsWith(restricted))) {
        const homeDir = os.homedir();
        if (!absoluteParent.startsWith(homeDir)) {
          return res.status(403).json({
            success: false,
            error: 'Cannot create directory in restricted location'
          });
        }
      }

      // Check if parent exists and is writable
      if (!fs.existsSync(absoluteParent)) {
        return res.status(404).json({
          success: false,
          error: 'Parent directory does not exist'
        });
      }

      try {
        fs.accessSync(absoluteParent, fs.constants.W_OK);
      } catch {
        return res.status(403).json({
          success: false,
          error: 'No write permission for parent directory'
        });
      }

      // Check if directory already exists
      if (fs.existsSync(newDirPath)) {
        return res.status(409).json({
          success: false,
          error: 'Directory already exists',
          path: newDirPath
        });
      }

      // Create directory
      try {
        fs.mkdirSync(newDirPath, { recursive: false });
        res.json({
          success: true,
          path: newDirPath,
          message: 'Directory created successfully'
        });
      } catch (mkdirError) {
        console.error('Error creating directory:', mkdirError);
        res.status(500).json({
          success: false,
          error: 'Failed to create directory'
        });
      }
    } catch (error) {
      console.error('Error in create directory endpoint:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/filesystem/home - Get home directory path
   */
  router.get('/home', (req: Request, res: Response) => {
    res.json({
      homePath: os.homedir()
    });
  });

  return router;
}
