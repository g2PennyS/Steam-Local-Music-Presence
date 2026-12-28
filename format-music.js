// Edit this function to customize the music line. Return an empty string to hide it.
module.exports = function formatMusic({title, artist, album}) {
  return '♫ ' + [title, artist].filter(Boolean).join(' - ')
}
