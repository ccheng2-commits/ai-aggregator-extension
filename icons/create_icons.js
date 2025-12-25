const fs = require('fs');

// 创建一个简单的 PNG 文件（1x1 蓝色像素作为占位符）
// 在实际使用时，用户需要替换为真正的图标

// 这是一个最小的有效 PNG (16x16 蓝色)
const icon16Base64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVQ4T2NkYGD4z0AEYBxVMKpgVAE2BSAxtfLAAQBWCQIRdHYd0QAAAABJRU5ErkJggg==';
const icon48Base64 = 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAAMklEQVRo3u3NMQEAAAgDsP0njQQODyBGcG9ypkD0AgAAAAAAAAAAAAAAAAAAAABwwQN8NALqL6P/DQAAAABJRU5ErkJggg==';
const icon128Base64 = 'iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAAPklEQVR42u3BAQ0AAAjDML/oOBmNYAY8PXUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAArugBcGwAgV0x4BgAAAAASUVORK5CYII=';

fs.writeFileSync('icon16.png', Buffer.from(icon16Base64, 'base64'));
fs.writeFileSync('icon48.png', Buffer.from(icon48Base64, 'base64'));
fs.writeFileSync('icon128.png', Buffer.from(icon128Base64, 'base64'));

console.log('Icons created successfully!');
