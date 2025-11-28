"""
Formatting functions for export operations
"""
from flask import Response
import xml.etree.ElementTree as ET
from xml.dom import minidom


def format_votable(results, dataset_id):
    """Format results as VOTable XML"""
    if not results:
        return Response('', mimetype='application/xml', status=204)
    
    # Create VOTable root
    votable = ET.Element('VOTABLE', {
        'version': '1.4',
        'xmlns': 'http://www.ivoa.net/xml/VOTable/v1.4',
        'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
        'xsi:schemaLocation': 'http://www.ivoa.net/xml/VOTable/v1.4 http://www.ivoa.net/xml/VOTable/v1.4'
    })
    
    # Add RESOURCE
    resource = ET.SubElement(votable, 'RESOURCE')
    ET.SubElement(resource, 'DESCRIPTION').text = f'Query results from {dataset_id}'
    
    # Add TABLE
    table = ET.SubElement(resource, 'TABLE')
    ET.SubElement(table, 'NAME').text = f'{dataset_id}_results'
    ET.SubElement(table, 'DESCRIPTION').text = 'Query results'
    
    # Get field definitions from results
    if results:
        for key, value in results[0].items():
            field_attrs = {
                'ID': str(key),
                'name': str(key),
                'datatype': get_votable_datatype(value)
            }
            if isinstance(value, str):
                field_attrs['arraysize'] = '*'
            field = ET.SubElement(table, 'FIELD', field_attrs)
        
        # Add DATA and TABLEDATA
        data = ET.SubElement(table, 'DATA')
        tabledata = ET.SubElement(data, 'TABLEDATA')
        
        # Add rows
        for row in results:
            tr = ET.SubElement(tabledata, 'TR')
            for key in results[0].keys():
                td = ET.SubElement(tr, 'TD')
                value = row.get(key, '')
                td.text = str(value) if value is not None else ''
    
    # Convert to string
    rough_string = ET.tostring(votable, encoding='unicode')
    reparsed = minidom.parseString(rough_string)
    pretty_xml = reparsed.toprettyxml(indent='  ')
    
    return Response(
        pretty_xml,
        mimetype='application/xml',
        headers={'Content-Disposition': f'attachment; filename={dataset_id}_results.xml'}
    )


def get_votable_datatype(value):
    """Determine VOTable datatype from Python value"""
    if isinstance(value, bool):
        return 'boolean'
    elif isinstance(value, int):
        return 'int'
    elif isinstance(value, float):
        return 'double'
    else:
        return 'char'


def format_url_list(results, dataset_id):
    """Format FITS file URLs as text list"""
    urls = []
    for row in results:
        # Try different possible field names for FITS filename
        filename = (row.get('fits_file') or 
                   row.get('filename') or 
                   row.get('image') or 
                   '')
        if filename:
            url = f"/api/fits/{dataset_id}/{filename}"
            urls.append(url)
    
    content = '\n'.join(urls)
    
    return Response(
        content,
        mimetype='text/plain',
        headers={'Content-Disposition': f'attachment; filename={dataset_id}_url_list.txt'}
    )


def generate_topcat_jnlp(votable_url):
    """
    Generate JNLP file for Topcat
    
    Args:
        votable_url: Full URL to the VOTable file (with query parameters)
    
    Returns:
        JNLP file content as string
    """
    # Topcat official JNLP location
    TOPCAT_CODEBASE = "http://www.star.bris.ac.uk/~mbt/topcat/"
    TOPCAT_JAR = "topcat-full.jar"
    
    # Generate JNLP content
    jnlp_content = f'''<?xml version="1.0" encoding="UTF-8"?>
<jnlp spec="1.0+" codebase="{TOPCAT_CODEBASE}" href="topcat.jnlp">
    <information>
        <title>TOPCAT</title>
        <vendor>University of Bristol</vendor>
        <description>Tool for OPerations on Catalogues And Tables</description>
        <description kind="short">TOPCAT Application</description>
        <offline-allowed/>
    </information>
    <security>
        <all-permissions/>
    </security>
    <resources>
        <j2se version="1.8+" java-vm-args="-Xmx1024m"/>
        <jar href="{TOPCAT_JAR}" main="true"/>
    </resources>
    <application-desc main-class="uk.ac.starlink.topcat.Topcat">
        <argument>-f</argument>
        <argument>{votable_url}</argument>
    </application-desc>
</jnlp>'''
    
    return jnlp_content

