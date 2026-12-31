// Chạy một file Python trong thư mục model: đưa JSON vào, nhận JSON ra.
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PYTHON = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];

const run = (command, module, input, timeout) => new Promise((resolve, reject) => {
  const child = execFile(command, ['-m', module], { cwd: ROOT, maxBuffer: 50 * 1024 * 1024, timeout },
    (error, stdout, stderr) => {
      if (error) return reject(Object.assign(error, { stderr }));
      if (stderr) console.warn(stderr.trim()); // vd có đội mô hình chưa từng thấy
      resolve(JSON.parse(stdout));
    });
  child.stdin.on('error', () => {}); // Lỗi khởi động đã được báo ở trên
  child.stdin.end(input);
});

export const runPython = async (module, input, timeout = 60_000) => {
  for (const command of PYTHON) {
    try {
      return await run(command, module, JSON.stringify(input), timeout);
    } catch (err) {
      // 9009: Windows chưa cài Python, chỉ có lối tắt mở Microsoft Store
      if (err.code !== 'ENOENT' && err.code !== 9009) throw new Error(err.stderr || err.message);
    }
  }
  throw Object.assign(new Error('Không tìm thấy Python. Cài Python 3.9 trở lên từ python.org rồi thử lại.'), { code: 'NO_PYTHON' });
};
