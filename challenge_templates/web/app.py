from flask import Flask, request, render_template_string
import os

app = Flask(__name__)

def get_flag():
    try:
        with open("flag.txt", "r") as f:
            return f.read().strip()
    except:
        return "Fake-flag-for-testing-the-challenges"

@app.route('/', methods=['GET', 'POST'])
def index():
    result = ""
    if request.method == 'POST':
        name = request.form.get('name', '')
        # SSTI Vulnerability
        template = f"""
        <div style="background:#f0f0f0; padding:20px;">
            <h3>Hello {name}!</h3>
            <p>Welcome to the admin panel.</p>
        </div>
        """
        try:
            result = render_template_string(template)
        except Exception as e:
            result = str(e)
            
    return f"""
    <html>
        <body>
            <h2>Admin Login</h2>
            <form method="POST">
                <input type="text" name="name" placeholder="Enter name...">
                <button type="submit">Login</button>
            </form>
            <div>{result}</div>
        </body>
    </html>
    """

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000)
