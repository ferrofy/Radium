using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace RadiumLauncher
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            string rootDir = Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory).TrimEnd('\\', '/');
            string lockPath = Path.Combine(rootDir, "Data", "server.lock");
            int port = ReadLockPort(lockPath);

            if (port <= 0 || !PingServer(port))
            {
                port = StartServerAndWait(rootDir, lockPath);
                if (port <= 0)
                {
                    MessageBox.Show(
                        "Radium server failed to start. Make sure Node.js is installed.",
                        "Radium",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }
            }

            OpenAppWindow("http://127.0.0.1:" + port + "/");
        }

        static int ReadLockPort(string lockPath)
        {
            try
            {
                if (!File.Exists(lockPath)) return 0;
                string text = File.ReadAllText(lockPath);
                Match match = Regex.Match(text, "\"port\"\\s*:\\s*(\\d+)");
                if (!match.Success) return 0;
                int port;
                return int.TryParse(match.Groups[1].Value, out port) ? port : 0;
            }
            catch
            {
                return 0;
            }
        }

        static bool PingServer(int port)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/ping");
                req.Method = "GET";
                req.Timeout = 800;
                req.ReadWriteTimeout = 800;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                using (Stream stream = res.GetResponseStream())
                {
                    if (res.StatusCode != HttpStatusCode.OK || stream == null) return false;
                    using (StreamReader reader = new StreamReader(stream))
                    {
                        string body = reader.ReadToEnd();
                        return body.Contains("radium");
                    }
                }
            }
            catch
            {
                return false;
            }
        }

        static string FindNodeExe()
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe")
            };
            foreach (string candidate in candidates)
            {
                if (!string.IsNullOrEmpty(candidate) && File.Exists(candidate)) return candidate;
            }
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(Path.PathSeparator))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                try
                {
                    string candidate = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
            return null;
        }

        static int StartServerAndWait(string rootDir, string lockPath)
        {
            string nodeExe = FindNodeExe();
            string serverScript = Path.Combine(rootDir, "Backend", "Server", "server.cjs");
            if (string.IsNullOrEmpty(nodeExe) || !File.Exists(serverScript))
            {
                return 0;
            }
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = nodeExe;
                psi.Arguments = "\"" + serverScript + "\" --auto-exit";
                psi.WorkingDirectory = rootDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);
            }
            catch
            {
                return 0;
            }

            for (int i = 0; i < 80; i++)
            {
                Thread.Sleep(100);
                int port = ReadLockPort(lockPath);
                if (port > 0 && PingServer(port))
                {
                    return port;
                }
            }
            return 0;
        }

        static string FindBrowserAppExe()
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new string[]
            {
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(local, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(local, "Google", "Chrome", "Application", "chrome.exe")
            };
            foreach (string candidate in candidates)
            {
                if (!string.IsNullOrEmpty(candidate) && File.Exists(candidate)) return candidate;
            }
            return null;
        }

        static void OpenAppWindow(string url)
        {
            string browser = FindBrowserAppExe();
            if (!string.IsNullOrEmpty(browser))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browser;
                    psi.Arguments = "--app=" + url + " --new-window --window-size=1360,860";
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = false;
                    Process.Start(psi);
                    return;
                }
                catch { }
            }
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }
    }
}
