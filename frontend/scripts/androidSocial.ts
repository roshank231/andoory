interface CatalogueGroup {
  slug: string
  children?: CatalogueGroup[]
  presets?: Array<{ slug: string }>
}

const platforms: Record<string, readonly string[]> = {
  instagram: ['instagram-feed-tall', 'instagram-portrait', 'instagram-post', 'instagram-story', 'instagram-reel', 'instagram-profile'],
  tiktok: ['tiktok-video', 'tiktok-photo-mode', 'tiktok-cover', 'tiktok-profile-photo'],
  youtube: ['youtube-thumbnail-4k', 'youtube-thumbnail', 'youtube-shorts', 'youtube-banner', 'youtube-profile'],
  facebook: ['facebook-feed-portrait', 'facebook-feed-square', 'facebook-post', 'facebook-story-reel', 'facebook-cover', 'facebook-profile'],
  linkedin: ['linkedin-post-square', 'linkedin-post-portrait', 'linkedin-post', 'linkedin-banner', 'linkedin-page-cover'],
  pinterest: ['pinterest-pin', 'pinterest-pin-square', 'pinterest-pin-fullbleed', 'pinterest-profile-cover'],
  x: ['x-post', 'x-image-square', 'x-image-portrait', 'x-header', 'x-profile'],
  snapchat: ['snapchat-story', 'snapchat-spotlight', 'snapchat-profile-picture'],
  threads: ['threads-post-portrait', 'threads-post-square', 'threads-video-vertical', 'threads-profile-picture'],
  bluesky: ['bluesky-post-square', 'bluesky-post-portrait', 'bluesky-post-landscape', 'bluesky-banner', 'bluesky-avatar'],
  reddit: ['reddit-post-portrait', 'reddit-post-square', 'reddit-post-landscape', 'reddit-community-banner-mobile', 'reddit-community-icon'],
  whatsapp: ['whatsapp-status-image', 'whatsapp-channel-post', 'whatsapp-profile-photo'],
  telegram: ['telegram-story', 'telegram-post-portrait', 'telegram-post-landscape', 'telegram-avatar'],
  twitch: ['twitch-profile-banner', 'twitch-video-player-banner', 'twitch-stream-overlay', 'twitch-profile-picture'],
  discord: ['discord-server-icon', 'discord-server-banner-hd', 'discord-profile-banner', 'discord-event-cover'],
  mastodon: ['mastodon-post-portrait', 'mastodon-post-square', 'mastodon-post-landscape', 'mastodon-header', 'mastodon-avatar'],
}

/** Package the recommended starting sizes from the same catalogue the web app uses. */
export function selectAndroidSocialPresets(tree: { groups: CatalogueGroup[] }): CatalogueGroup {
  const social = tree.groups.find((group) => group.slug === 'social')
  if (!social) throw new Error('The size catalogue is missing its social media group.')
  const children = Object.entries(platforms).map(([slug, ids]) => {
    const platform = social.children?.find((group) => group.slug === slug)
    if (!platform) throw new Error(`The size catalogue is missing ${slug}.`)
    const presets = ids.map((id) => {
      const preset = platform.presets?.find((entry) => entry.slug === id)
      if (!preset) throw new Error(`The size catalogue is missing ${id}.`)
      return preset
    })
    return { ...platform, presets }
  })
  return { ...social, children }
}
