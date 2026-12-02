using System.Diagnostics;
using System.Security.Principal;
using System.ServiceProcess;
using System.Text.RegularExpressions;
using Microsoft.Win32;
using NodeGate.Agent;
using NodeGate.Common;

namespace NodeGate.Setup;

/// <summary>
/// O NodeGate-Setup.exe instala a si mesmo: copia para Program Files, registra o serviço
/// (LocalSystem, automático, reinicia se cair), libera Ctrl+Alt+Del por software e cria a
/// entrada em "Aplicativos instalados". Sem MSI e sem dependências.
/// </summary>
internal static partial class Installer
{
    private const string UninstallKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\NodeGate";
    /// <summary>App da bandeja abre sozinho em todo login (como o usuário, sem UAC).</summary>
    private const string RunKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Run";
    private static string ShortcutPath => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), "NodeGate.lnk");

    public static bool IsAdmin => new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);

    public static bool IsInstalled => ServiceController.GetServices().Any(s => s.ServiceName.Equals(Paths.ServiceName, StringComparison.OrdinalIgnoreCase));

    /// <summary>Versão do executável instalado (null = não encontrado).</summary>
    public static Version? InstalledVersion
    {
        get
        {
            try
            {
                if (!File.Exists(Paths.InstalledExe)) return null;
                var f = System.Diagnostics.FileVersionInfo.GetVersionInfo(Paths.InstalledExe);
                return new Version(f.FileMajorPart, f.FileMinorPart, f.FileBuildPart);
            }
            catch { return null; }
        }
    }

    public static Version CurrentVersion => Version.Parse(Paths.Version);

    /// <summary>Este arquivo é uma versão mais nova que a instalada: a janela oferece atualizar.</summary>
    public static bool IsUpgrade => !RunningInstalled && IsInstalled && InstalledVersion is { } v && CurrentVersion > v;

    public static bool RunningInstalled => string.Equals(Path.GetFullPath(Paths.CurrentExe), Path.GetFullPath(Paths.InstalledExe), StringComparison.OrdinalIgnoreCase);

    /// <summary>Instalador gerado pelo painel já com o código: NodeGate-Setup-ABCD-EFGH.exe.</summary>
    public static string? CodeFromFileName()
    {
        var m = SetupCode().Match(Path.GetFileNameWithoutExtension(Paths.CurrentExe));
        return m.Success ? (m.Groups[1].Value + m.Groups[2].Value).ToUpperInvariant() : null;
    }

    [GeneratedRegex(@"setup[-_ ]([a-z0-9]{4})-?([a-z0-9]{4})(?![a-z0-9])", RegexOptions.IgnoreCase)]
    private static partial Regex SetupCode();

    public static void Install(Action<string>? progress = null)
    {
        if (!IsAdmin) throw new UnauthorizedAccessException("execute como administrador");
        void P(string s) { Log.Info("instalação: " + s); progress?.Invoke(s); }

        P("Parando versão anterior…");
        StopService();

        P("Copiando arquivos…");
        Directory.CreateDirectory(Paths.InstallDir);
        if (!RunningInstalled)
        {
            for (int i = 0; ; i++)
            {
                try { File.Copy(Paths.CurrentExe, Paths.InstalledExe, true); break; }
                catch (IOException) when (i < 20) { Thread.Sleep(500); } // processo antigo ainda saindo
            }
        }

        P("Registrando o serviço…");
        if (!IsInstalled)
            Sc($"create {Paths.ServiceName} binPath= \"\\\"{Paths.InstalledExe}\\\" --service\" start= auto obj= LocalSystem DisplayName= \"NodeGate Agent\"");
        else
            Sc($"config {Paths.ServiceName} binPath= \"\\\"{Paths.InstalledExe}\\\" --service\" start= auto");
        Sc($"description {Paths.ServiceName} \"Acesso remoto e gerenciamento pelo painel NodeGate.\"");
        Sc($"failure {Paths.ServiceName} reset= 86400 actions= restart/5000/restart/10000/restart/30000");

        // Ctrl+Alt+Del enviado por serviço (SendSAS): 1 = serviços, 3 = serviços + acessibilidade.
        using (var k = Registry.LocalMachine.CreateSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System"))
        {
            var cur = k.GetValue("SoftwareSASGeneration") as int? ?? 0;
            if (cur is 0 or 2) k.SetValue("SoftwareSASGeneration", cur == 2 ? 3 : 1, RegistryValueKind.DWord);
        }

        using (var k = Registry.LocalMachine.CreateSubKey(UninstallKey))
        {
            k.SetValue("DisplayName", "NodeGate Agent");
            k.SetValue("DisplayVersion", Paths.Version);
            k.SetValue("Publisher", "NodeGate");
            k.SetValue("DisplayIcon", Paths.InstalledExe);
            k.SetValue("InstallLocation", Paths.InstallDir);
            k.SetValue("UninstallString", $"\"{Paths.InstalledExe}\" --uninstall");
            k.SetValue("QuietUninstallString", $"\"{Paths.InstalledExe}\" --uninstall /S");
            k.SetValue("URLInfoAbout", "https://nodegate.com.br");
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            k.SetValue("EstimatedSize", (int)(new FileInfo(Paths.InstalledExe).Length / 1024), RegistryValueKind.DWord);
        }

        using (var k = Registry.LocalMachine.CreateSubKey(RunKey))
            k.SetValue("NodeGate", $"\"{Paths.InstalledExe}\" --tray");

        try { CreateShortcut(); } catch (Exception e) { Log.Warn("atalho: " + e.Message); }
        Paths.EnsureDataDir();

        P("Iniciando o serviço…");
        StartService();
        P("Instalado.");
    }

    public static int InstallSilent(string? code)
    {
        try
        {
            Install();
            if (code != null && !AgentConfig.Load().Paired)
                AgentCore.Pair(AgentConfig.Load().Server, code).GetAwaiter().GetResult();
            return 0;
        }
        catch (Exception e) { Log.Error("instalação silenciosa", e); return 1; }
    }

    /// <summary>Chamado pelo serviço (update_agent) com o instalador novo: troca o executável e religa.</summary>
    public static int Update()
    {
        try
        {
            Thread.Sleep(1500); // deixa o comando responder ao painel
            Install();
            return 0;
        }
        catch (Exception e)
        {
            Log.Error("atualização", e);
            try { StartService(); } catch { }
            return 1;
        }
    }

    public static int Uninstall(bool quiet)
    {
        if (!IsAdmin) { Elevate("--uninstall" + (quiet ? " /S" : "")); return 0; }
        if (!quiet && MessageBox.Show("Remover o NodeGate deste computador?\n\nO serviço, o ícone da bandeja, as senhas e o histórico de acessos serão apagados e o acesso remoto deixará de funcionar.",
                "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;
        try
        {
            StopService();
            if (IsInstalled) Sc($"delete {Paths.ServiceName}");
            foreach (var p in Process.GetProcessesByName("NodeGate").Where(p => p.Id != Environment.ProcessId))
                try { p.Kill(); } catch { }
            Registry.LocalMachine.DeleteSubKeyTree(UninstallKey, false);
            try { using var run = Registry.LocalMachine.OpenSubKey(RunKey, true); run?.DeleteValue("NodeGate", false); } catch { }
            try { File.Delete(ShortcutPath); } catch { }
            try { Directory.Delete(Paths.DataDir, true); } catch { }
            // O próprio executável está em uso: apaga a pasta depois que este processo sair.
            Process.Start(new ProcessStartInfo("cmd.exe", $"/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"{Paths.InstallDir}\"")
            { CreateNoWindow = true, UseShellExecute = false });
            Log.Info("desinstalado");
            if (!quiet) MessageBox.Show("NodeGate removido.", "NodeGate", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 0;
        }
        catch (Exception e)
        {
            Log.Error("desinstalação", e);
            if (!quiet) MessageBox.Show("Falha ao remover: " + e.Message, "NodeGate", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    public static void Elevate(string args)
    {
        Process.Start(new ProcessStartInfo(Paths.CurrentExe, args) { UseShellExecute = true, Verb = "runas" });
    }

    public static void StopService()
    {
        if (!IsInstalled) return;
        using var sc = new ServiceController(Paths.ServiceName);
        if (sc.Status is ServiceControllerStatus.Stopped) return;
        try { sc.Stop(); sc.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(20)); }
        catch (Exception e) { Log.Warn("parar serviço: " + e.Message); }
        foreach (var p in Process.GetProcessesByName("NodeGate").Where(p => p.Id != Environment.ProcessId))
            try { if (string.Equals(p.MainModule?.FileName, Paths.InstalledExe, StringComparison.OrdinalIgnoreCase)) p.Kill(); } catch { }
    }

    public static void StartService()
    {
        using var sc = new ServiceController(Paths.ServiceName);
        if (sc.Status != ServiceControllerStatus.Running) { sc.Start(); sc.WaitForStatus(ServiceControllerStatus.Running, TimeSpan.FromSeconds(20)); }
    }

    public static void RestartService() { StopService(); StartService(); }

    private static void Sc(string args)
    {
        using var p = Process.Start(new ProcessStartInfo("sc.exe", args) { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true })!;
        var output = p.StandardOutput.ReadToEnd();
        p.WaitForExit();
        if (p.ExitCode != 0) throw new InvalidOperationException($"sc {args.Split(' ')[0]}: {output.Trim()}");
    }

    private static void CreateShortcut()
    {
        var t = Type.GetTypeFromProgID("WScript.Shell") ?? throw new InvalidOperationException("WScript.Shell");
        dynamic shell = Activator.CreateInstance(t)!;
        dynamic lnk = shell.CreateShortcut(ShortcutPath);
        lnk.TargetPath = Paths.InstalledExe;
        lnk.WorkingDirectory = Paths.InstallDir;
        lnk.Description = "NodeGate — acesso remoto, senhas e histórico de acessos";
        lnk.IconLocation = Paths.InstalledExe + ",0";
        lnk.Save();
    }
}
