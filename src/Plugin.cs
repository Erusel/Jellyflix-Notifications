using System;
using Jellyflix.Notifications.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyflix.Notifications;

/// <summary>
/// Jellyflix Notifications : Cloche de notifications des nouveautés.
/// Ses scripts (dossier Web) sont chargés dans le client web par Jellyflix Core.
/// </summary>
public sealed class Plugin : BasePlugin<PluginConfiguration>
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
    }

    public override string Name => "Jellyflix Notifications";

    public override Guid Id => Guid.Parse("771e86fc-cb9a-4852-bbbc-6725f993db66");

    public override string Description => "Cloche dans la barre du haut avec les films et épisodes ajoutés récemment, alerte quand un média arrive, notification du navigateur en option. Nécessite Jellyflix Core.";

    /// <summary>Ordre de chargement dans le bundle Jellyflix (Core = 0, Animations = 90).</summary>
    public int JellyflixOrder => 80;
}
