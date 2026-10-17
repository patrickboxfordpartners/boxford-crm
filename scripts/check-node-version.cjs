const { engines } = require('../package.json')
// The project's Node requirement is a single inclusive minimum (>=x.y.z).
const minimum = engines.node.slice(2).split('.').map(Number)
const current = process.versions.node.split('.').map(Number)

for (let i = 0; i < minimum.length; i++) {
  if (current[i] > minimum[i]) break
  if (current[i] < minimum[i]) {
    console.error(`Node.js ${engines.node} is required; found ${process.versions.node}.`)
    process.exit(1)
  }
}
