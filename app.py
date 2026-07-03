import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# Feed URL for BigQuery Release Notes
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_content(content_html):
    """
    Parses the CDATA HTML content of a release note entry, splitting it by 
    <h3> headers (e.g. <h3>Feature</h3>, <h3>Changed</h3>) so we can present 
    individual updates as separate items that the user can read and tweet.
    """
    if not content_html:
        return []
    
    # Find all occurrences of <h3>[Category]</h3> followed by content,
    # until the next <h3> or the end of the string.
    matches = re.findall(r'<h3>(.*?)</h3>\s*(.*?)(?=\s*<h3>|$)', content_html, re.DOTALL)
    updates = []
    
    for category, detail in matches:
        category = category.strip()
        detail = detail.strip()
        updates.append({
            'category': category,
            'description': detail
        })
        
    # Fallback if no <h3> tags are present in the release note content
    if not updates:
        updates.append({
            'category': 'Update',
            'description': content_html.strip()
        })
        
    return updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    try:
        # Request feed with custom User-Agent to prevent blockages
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns)
            title_text = title.text.strip() if title is not None and title.text else 'Unknown Date'
            
            updated = entry.find('atom:updated', ns)
            updated_text = updated.text.strip() if updated is not None and updated.text else ''
            
            link_node = entry.find('atom:link', ns)
            link_href = link_node.attrib.get('href', '') if link_node is not None else ''
            
            content_node = entry.find('atom:content', ns)
            content_html = content_node.text if content_node is not None and content_node.text else ''
            
            parsed_updates = parse_release_content(content_html)
            
            entries.append({
                'title': title_text,
                'updated': updated_text,
                'link': link_href,
                'updates': parsed_updates
            })
            
        return jsonify({
            'status': 'success',
            'feed_title': 'BigQuery Release Notes',
            'entries': entries
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    # Running locally
    app.run(debug=True, port=5000)
